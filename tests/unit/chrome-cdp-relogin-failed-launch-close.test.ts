/**
 * A launch that times out has already spawned Chrome. close() after the failed open() must stop
 * that process; a caller (or test) that skips close() leaves it running. Seen in the #3861 run on
 * 18 Dec 2026: the plain warm-up test's open() timed out, the test had no finally close, and its
 * Chrome ran on for 19 minutes past its file and browser lane until the run's leftover reaper.
 *
 * The stand-in "Chrome" is a shell script that records its pid and never writes DevToolsActivePort,
 * so open() always reaches chrome-launch-timeout. No real browser starts.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ChromeCdpReloginBrowser } from '../../src/core/ChromeCdpReloginBrowser.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'chrome-cdp-relogin-failed-launch-close.test cleanup' });
  }
});

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function silentChrome(): { bin: string; pidFile: string; profile: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relogin-failed-launch-'));
  dirs.push(dir);
  const bin = path.join(dir, 'chrome');
  const pidFile = path.join(dir, 'pid');
  fs.writeFileSync(bin, `#!/bin/sh\necho $$ > "${pidFile}"\nexec sleep 60\n`, { mode: 0o755 });
  return { bin, pidFile, profile: path.join(dir, 'profile') };
}

async function readPid(pidFile: string): Promise<number> {
  for (let i = 0; i < 250; i++) {
    try {
      const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
      if (Number.isInteger(pid) && pid > 0) return pid;
    } catch { /* not written yet */ }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('stand-in chrome never wrote its pid');
}

describe('ChromeCdpReloginBrowser after a launch timeout', () => {
  it('leaves the spawned process running until close(), and close() stops it', async () => {
    const fake = silentChrome();
    const browser = new ChromeCdpReloginBrowser({ userDataDir: fake.profile, chromePath: fake.bin, headless: true, launchTimeoutMs: 300 });
    let pid = 0;
    try {
      await expect(browser.open('data:text/html,<title>x</title>')).rejects.toThrow('chrome-launch-timeout');
      pid = await readPid(fake.pidFile);
      // The failed open does not stop the process: this is why every caller needs close() in finally.
      expect(alive(pid)).toBe(true);
    } finally {
      await browser.close();
    }
    expect(alive(pid)).toBe(false);
  }, 30_000);
});
