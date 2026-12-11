import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addLaunchdInteractiveProcessType,
  readLaunchdProcessType,
} from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// The real setup generator must never reach the host's launchd from a test.
const launchctlCalls = vi.hoisted(() => [] as string[][]);
vi.mock('node:child_process', async (original) => {
  const actual = await original<typeof import('node:child_process')>();
  return {
    ...actual,
    execFileSync: vi.fn((command: string, args: string[], options: unknown) => {
      if (command === 'launchctl' || String(command).endsWith('/launchctl')) {
        launchctlCalls.push(args);
        return Buffer.alloc(0);
      }
      if (command === 'plutil') return Buffer.alloc(0);
      return (actual.execFileSync as (c: string, a: string[], o: unknown) => unknown)(command, args, options);
    }),
  };
});

/** The shape installAutoStart wrote before this change: no ProcessType. */
const legacyPlist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>ai.instar.echo</string>
    <key>ThrottleInterval</key>
    <integer>10</integer>
    <key>HardResourceLimits</key>
    <dict>
        <key>NumberOfProcesses</key>
        <integer>2048</integer>
    </dict>
</dict>
</plist>`;

describe('readLaunchdProcessType', () => {
  it('is null when the plist declares none', () => {
    expect(readLaunchdProcessType(legacyPlist)).toBeNull();
  });
  it('reads a declared value, whitespace-tolerant', () => {
    expect(readLaunchdProcessType('<key>ProcessType</key>\n\t<string> Background </string>')).toBe('Background');
  });
});

describe('addLaunchdInteractiveProcessType', () => {
  it('adds Interactive to a plist that declares no ProcessType, as a top-level key', () => {
    const out = addLaunchdInteractiveProcessType(legacyPlist);
    expect(readLaunchdProcessType(out)).toBe('Interactive');
    // Inserted at the top-level dict, after the nested limits dict closes.
    expect(out.indexOf('<key>ProcessType</key>')).toBeGreaterThan(out.indexOf('<integer>2048</integer>'));
    expect(out.endsWith('</dict>\n</plist>')).toBe(true);
  });

  it('changes nothing else in the plist', () => {
    const out = addLaunchdInteractiveProcessType(legacyPlist);
    const removed = out.replace('    <key>ProcessType</key>\n    <string>Interactive</string>\n', '');
    expect(removed).toBe(legacyPlist);
  });

  it('is idempotent: a second pass is a no-op', () => {
    const once = addLaunchdInteractiveProcessType(legacyPlist);
    expect(addLaunchdInteractiveProcessType(once)).toBe(once);
  });

  it('never overrides an operator-chosen ProcessType', () => {
    const chosen = legacyPlist.replace('</dict>\n</plist>', '    <key>ProcessType</key>\n    <string>Background</string>\n</dict>\n</plist>');
    expect(addLaunchdInteractiveProcessType(chosen)).toBe(chosen);
  });

  it('leaves a plist it does not recognise untouched', () => {
    const odd = '<plist><array/></plist>';
    expect(addLaunchdInteractiveProcessType(odd)).toBe(odd);
  });
});

describe('installAutoStart writes ProcessType Interactive into the generated plist', () => {
  const dirs: string[] = [];
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'launchd-process-type.test:cleanup' });
  });

  it('the real setup generator carries the key (new agents)', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'launchd-process-type-'));
    dirs.push(home);
    vi.spyOn(os, 'homedir').mockReturnValue(home);
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin');
    vi.stubEnv('INSTAR_SKIP_LAUNCHCTL_LOAD', '1');
    const project = path.join(home, 'agent');
    fs.mkdirSync(path.join(project, '.instar'), { recursive: true });
    const { installAutoStart } = await import('../../src/commands/setup.js');
    expect(installAutoStart('agent', project, true, { force: true, noStart: true })).toBe(true);
    const plist = fs.readFileSync(path.join(home, 'Library', 'LaunchAgents', 'ai.instar.agent.plist'), 'utf-8');
    expect(readLaunchdProcessType(plist)).toBe('Interactive');
    // Never a load against the host from this test.
    expect(launchctlCalls.filter((a) => a.includes('bootstrap') || a.includes('load'))).toEqual([]);
  });
});

describe('PostUpdateMigrator.migrateLaunchdProcessType (existing agents)', () => {
  const dirs: string[] = [];
  let originalHome: string | undefined;
  afterEach(() => {
    if (originalHome !== undefined) process.env.HOME = originalHome;
    else delete process.env.HOME;
    vi.restoreAllMocks();
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'launchd-process-type.test:cleanup' });
  });

  async function setup(plist: string | null) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-process-type-'));
    dirs.push(tmp);
    const projectDir = path.join(tmp, 'agent');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    const home = path.join(tmp, 'home');
    const agents = path.join(home, 'Library', 'LaunchAgents');
    fs.mkdirSync(agents, { recursive: true });
    originalHome = process.env.HOME;
    process.env.HOME = home;
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin');
    const plistPath = path.join(agents, 'ai.instar.migtest.plist');
    if (plist !== null) fs.writeFileSync(plistPath, plist);
    const { PostUpdateMigrator } = await import('../../src/core/PostUpdateMigrator.js');
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'migtest' });
    const run = () => {
      const result = { upgraded: [] as string[], errors: [] as string[], skipped: [] as string[] };
      (migrator as unknown as { migrateLaunchdProcessType: (r: typeof result) => void }).migrateLaunchdProcessType(result);
      return result;
    };
    return { plistPath, agents, run };
  }

  it('adds the key to a deployed plist that lacks it, keeps a backup, and never touches launchd', async () => {
    const { plistPath, agents, run } = await setup(legacyPlist);
    const r = run();
    expect(r.errors).toEqual([]);
    expect(r.upgraded.some((s) => s.startsWith('launchd process type: added'))).toBe(true);
    expect(readLaunchdProcessType(fs.readFileSync(plistPath, 'utf-8'))).toBe('Interactive');
    expect(fs.readdirSync(agents).some((f) => f.startsWith('ai.instar.migtest.plist.bak-'))).toBe(true);
    expect(launchctlCalls).toEqual([]);
  });

  it('a second run is a no-op', async () => {
    const { plistPath, run } = await setup(legacyPlist);
    run();
    const after = fs.readFileSync(plistPath, 'utf-8');
    const r = run();
    expect(r.upgraded).toEqual([]);
    expect(r.skipped).toContain('launchd process type: already Interactive');
    expect(fs.readFileSync(plistPath, 'utf-8')).toBe(after);
  });

  it('leaves an operator-chosen ProcessType alone', async () => {
    const chosen = legacyPlist.replace('</dict>\n</plist>', '    <key>ProcessType</key>\n    <string>Standard</string>\n</dict>\n</plist>');
    const { plistPath, run } = await setup(chosen);
    const r = run();
    expect(r.skipped).toContain('launchd process type: already Standard');
    expect(fs.readFileSync(plistPath, 'utf-8')).toBe(chosen);
  });

  it('skips when no plist is present', async () => {
    const { run } = await setup(null);
    expect(run().skipped).toContain('launchd process type: no launchd plist present');
  });
});
