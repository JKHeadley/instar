/**
 * The two reads the browser-care sweep needs that touch a running browser or its
 * folders (docs/specs/machine-self-maintenance.md, Part B, "Unsaved input and
 * downloads"). Both are reads. Kept outside `monitoring/machineMaintenance/` because
 * the per-tab check runs the installed `chrome-unsaved.sh` helper, and that folder
 * holds a source rule that it cannot run any command but its fixed readings.
 */
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TabCheck } from '../monitoring/machineMaintenance/BrowserCare.js';

export const UNSAVED_CHECK_TIMEOUT_MS = 60_000;

/**
 * Parses `chrome-unsaved.sh` output: one `tab <window>.<tab> yes|no|unreadable` line per
 * tab, then `done`. Output without `done`, or with no tab lines, is unreadable: nothing is
 * closed to find out.
 */
export function parseUnsavedOutput(output: string): TabCheck[] | 'unreadable' {
  const lines = output.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines[lines.length - 1] !== 'done') return 'unreadable';
  const tabs: TabCheck[] = [];
  for (const line of lines.slice(0, -1)) {
    const m = /^tab \d+\.\d+ (yes|no|unreadable)$/.exec(line);
    if (!m) return 'unreadable';
    tabs.push(m[1] as TabCheck);
  }
  return tabs.length > 0 ? tabs : 'unreadable';
}

/** Runs the installed helper for one profile. A non-zero exit or a timeout is unreadable. */
export function makeTabChecker(agentHome: string, platform: NodeJS.Platform = process.platform) {
  const script = path.join(agentHome, '.instar', 'scripts', 'browser', 'chrome-unsaved.sh');
  return (userDataDir: string): Promise<TabCheck[] | 'unreadable'> => new Promise((resolve) => {
    if (platform !== 'darwin' || !fs.existsSync(script)) { resolve('unreadable'); return; }
    execFile('/bin/bash', [script, userDataDir], { timeout: UNSAVED_CHECK_TIMEOUT_MS, maxBuffer: 64 * 1024 },
      (err, stdout) => resolve(err ? 'unreadable' : parseUnsavedOutput(stdout)));
  });
}

/** The profile's download folder: its own setting, else ~/Downloads. */
export function downloadFolder(userDataDir: string, home: string = os.homedir()): string {
  try {
    const prefs = JSON.parse(fs.readFileSync(path.join(userDataDir, 'Default', 'Preferences'), 'utf-8')) as { download?: { default_directory?: unknown } };
    const dir = prefs.download?.default_directory;
    if (typeof dir === 'string' && path.isAbsolute(dir)) return dir;
  } catch { /* @silent-fallback-ok — an unreadable Preferences file uses Chrome's default folder. */ }
  return path.join(home, 'Downloads');
}

// A system permission prompt can suspend even a stat indefinitely. Keep both
// operations out of the server and its filesystem worker pool.
const downloadReader = `
  const fs = require('node:fs');
  const path = require('node:path');
  const folder = process.argv[1];
  const cutoff = Number(process.argv[2]);
  let names;
  try { names = fs.readdirSync(folder); }
  catch (err) {
    if (err.code !== 'ENOENT') throw err;
    names = [];
  }
  const active = names.some(name => name.endsWith('.crdownload') &&
    fs.statSync(path.join(folder, name)).mtimeMs > cutoff);
  process.stdout.write(active ? '1' : '0');
`;

function startDownloadReader(folder: string, cutoff: number) {
  return spawn(process.execPath, ['-e', downloadReader, '--', folder, String(cutoff)], {
    stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
  });
}

// A process held by the OS may survive SIGKILL, so a folder that timed out is asked again only after an
// hour. Never giving up on it matters too: a busy server can miss the limit although the folder is healthy.
const ASK_AGAIN_MS = 60 * 60_000;
const timedOutFolders = new Map<string, number>();

/** True when a .crdownload changed in the last freshMs, null when unreadable. */
export function makeDownloadCheck(
  freshMs: number, now: () => number = Date.now, home: string = os.homedir(),
  timeoutMs = 5_000, start = startDownloadReader,
) {
  return async (userDataDir: string): Promise<boolean | null> => {
    const folder = downloadFolder(userDataDir, home);
    if (now() - (timedOutFolders.get(folder) ?? -Infinity) < ASK_AGAIN_MS) return null;
    let child: ReturnType<typeof startDownloadReader>;
    try { child = start(folder, now() - freshMs); }
    catch { return null; } // @silent-fallback-ok — a failed launch keeps the browser open

    if (!child.stdout) {
      child.on('error', () => { /* @silent-fallback-ok — failed spawn has no output pipe */ });
      child.unref();
      return null;
    }
    return new Promise<boolean | null>((resolve) => {
      let output = '';
      const finish = (result: boolean | null) => {
        clearTimeout(timer);
        child.stdout.destroy();
        resolve(result);
      };
      const timer = setTimeout(() => {
        timedOutFolders.set(folder, now());
        finish(null);
        try { child.kill('SIGKILL'); }
        catch { /* @silent-fallback-ok — already unreferenced, and not asked again for an hour */ }
      }, timeoutMs);
      child.unref();
      child.on('error', () => finish(null));
      child.stdout.on('error', () => finish(null));
      child.stdout.on('data', (chunk: Buffer) => { if (output.length <= 1) output += chunk.toString(); });
      child.once('close', (code) => finish(code === 0 && (output === '0' || output === '1') ? output === '1' : null));
    });
  };
}
