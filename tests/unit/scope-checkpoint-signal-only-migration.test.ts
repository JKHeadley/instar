/**
 * Unit — the update and fresh-install paths of docs/specs/scope-checkpoint-signal-only.md §4:
 * write order (no-op checkpoint first, collector only after it), atomic replacement, the gated
 * settings reconciliation (managed collector entries, 5-second timeout, never Stop), and fresh
 * installs that carry both scope scripts with the agent's real port.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { installCodexHooks } from '../../src/core/installCodexHooks.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
type Hook = { type?: string; command?: string; timeout?: number };
type Entry = { matcher?: string; hooks?: Hook[] };

const ROOT = process.cwd();
const OLD_CHECKPOINT = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'scope-coherence-checkpoint-pr4136-b46f7ba3.js'), 'utf-8');
const OLD_COLLECTOR = '// old collector body (fixture)\n';
const CMD = PostUpdateMigrator.SCOPE_COLLECTOR_COMMAND;
const STOP_CMD = 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/scope-coherence-checkpoint.js"';

let proj: string;
let stateDir: string;
let hooksDir: string;

beforeEach(() => {
  proj = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-signal-mig-'));
  stateDir = path.join(proj, '.instar');
  hooksDir = path.join(stateDir, 'hooks', 'instar');
  fs.mkdirSync(hooksDir, { recursive: true });
  fs.mkdirSync(path.join(proj, '.claude'), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(proj, { recursive: true, force: true, operation: 'tests/unit/scope-checkpoint-signal-only-migration.test.ts:afterEach' });
});

function migrator(port = 4042): PostUpdateMigrator {
  return new PostUpdateMigrator({ projectDir: proj, stateDir, port, hasTelegram: false, projectName: 'scope-signal' });
}
function migrateHooks(m: PostUpdateMigrator): MigrationResult {
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateHooks(r: MigrationResult): void }).migrateHooks(r);
  return r;
}
function migrateSettings(m: PostUpdateMigrator): MigrationResult {
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateSettings(r: MigrationResult): void }).migrateSettings(r);
  return r;
}
function reconcile(m: PostUpdateMigrator, postToolUse: Entry[]): boolean {
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  return (m as unknown as { reconcileScopeCollectorRegistrations(p: Entry[], r: MigrationResult): boolean })
    .reconcileScopeCollectorRegistrations(postToolUse, r);
}
const read = (name: string) => fs.readFileSync(path.join(hooksDir, name), 'utf-8');
const seedOldScripts = () => {
  fs.writeFileSync(path.join(hooksDir, 'scope-coherence-checkpoint.js'), OLD_CHECKPOINT);
  fs.writeFileSync(path.join(hooksDir, 'scope-coherence-collector.js'), OLD_COLLECTOR);
};
const installNoopCheckpoint = () =>
  fs.writeFileSync(path.join(hooksDir, 'scope-coherence-checkpoint.js'), (migrator() as unknown as { getHookContent(n: string): string }).getHookContent('scope-coherence-checkpoint'));
const settingsPath = () => path.join(proj, '.claude', 'settings.json');
const writeSettings = (v: unknown) => fs.writeFileSync(settingsPath(), JSON.stringify(v, null, 2));
const readSettings = () => JSON.parse(fs.readFileSync(settingsPath(), 'utf-8'));
const oldSettings = () => ({ hooks: { Stop: [{ matcher: '', hooks: [{ type: 'command', command: STOP_CMD, timeout: 10000 }] }] } });
const collectorEntries = (postToolUse: Entry[]) =>
  postToolUse.flatMap(e => (e.hooks || []).filter(h => PostUpdateMigrator.isScopeCollectorCommand(h.command)).map(h => ({ matcher: e.matcher, timeout: h.timeout })));

describe('write order on update', () => {
  it('a clean update writes the no-op checkpoint, then the new collector', () => {
    seedOldScripts();
    const r = migrateHooks(migrator());
    expect(r.errors.filter(e => e.startsWith('scope-coherence'))).toEqual([]);
    expect(read('scope-coherence-checkpoint.js')).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
    expect(read('scope-coherence-collector.js')).toContain('hookSpecificOutput');
  });

  it('a failed checkpoint replacement leaves both old scripts, and the collector is not attempted', () => {
    seedOldScripts();
    const m = migrator();
    const real = m.replaceScopeHookAtomic.bind(m);
    const spy = vi.spyOn(m, 'replaceScopeHookAtomic').mockImplementation((dir, name, content) => {
      if (name === 'scope-coherence-checkpoint.js') throw new Error('injected');
      real(dir, name, content);
    });
    const r = migrateHooks(m);
    expect(read('scope-coherence-checkpoint.js')).toBe(OLD_CHECKPOINT);
    expect(read('scope-coherence-collector.js')).toBe(OLD_COLLECTOR);
    expect(spy.mock.calls.map(c => c[1])).toEqual(['scope-coherence-checkpoint.js']);
    expect(r.errors.some(e => e.startsWith('scope-coherence-checkpoint.js'))).toBe(true);
  });

  it('a failed collector replacement leaves the old collector next to the no-op Stop (later nudges, never a block)', () => {
    seedOldScripts();
    const m = migrator();
    const real = m.replaceScopeHookAtomic.bind(m);
    vi.spyOn(m, 'replaceScopeHookAtomic').mockImplementation((dir, name, content) => {
      if (name === 'scope-coherence-collector.js') throw new Error('injected');
      real(dir, name, content);
    });
    migrateHooks(m);
    expect(read('scope-coherence-checkpoint.js')).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
    expect(read('scope-coherence-collector.js')).toBe(OLD_COLLECTOR);
  });

  it('a temporary file that fails part-way leaves the target whole and no temporary file behind', () => {
    seedOldScripts();
    const m = migrator();
    const realWrite = fs.writeFileSync;
    vi.spyOn(fs, 'writeFileSync').mockImplementation(((f: fs.PathOrFileDescriptor, data: unknown, opts?: unknown) => {
      if (typeof f === 'string' && f.includes('scope-coherence-checkpoint.js.tmp-')) {
        realWrite(f, String(data).slice(0, 40), opts as fs.WriteFileOptions);
        throw new Error('disk full (injected)');
      }
      return realWrite(f, data as string, opts as fs.WriteFileOptions);
    }) as typeof fs.writeFileSync);
    expect(() => m.replaceScopeHookAtomic(hooksDir, 'scope-coherence-checkpoint.js', 'NEW BODY')).toThrow(/injected/);
    expect(read('scope-coherence-checkpoint.js')).toBe(OLD_CHECKPOINT);
    expect(fs.readdirSync(hooksDir).filter(f => f.includes('.tmp-'))).toEqual([]);
  });

  it('a failed rename leaves the target whole and cleans the temporary file', () => {
    seedOldScripts();
    const m = migrator();
    vi.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('rename failed (injected)'); });
    expect(() => m.replaceScopeHookAtomic(hooksDir, 'scope-coherence-collector.js', 'NEW')).toThrow(/injected/);
    expect(read('scope-coherence-collector.js')).toBe(OLD_COLLECTOR);
    expect(fs.readdirSync(hooksDir).filter(f => f.includes('.tmp-'))).toEqual([]);
  });
});

describe('settings reconciliation (gated on the installed no-op body)', () => {
  it('the old Stop entry and no collector entries gain the managed collector entries with timeout 5, and Stop is kept', () => {
    installNoopCheckpoint();
    const settings = oldSettings() as { hooks: { Stop: Entry[]; PostToolUse?: Entry[] } };
    settings.hooks.PostToolUse = [];
    expect(reconcile(migrator(), settings.hooks.PostToolUse)).toBe(true);
    expect(collectorEntries(settings.hooks.PostToolUse).sort((a, b) => a.matcher!.localeCompare(b.matcher!))).toEqual(
      ['Bash', 'Edit', 'Read', 'Skill', 'Write'].map(matcher => ({ matcher, timeout: 5 })),
    );
    expect(settings.hooks.Stop).toEqual(oldSettings().hooks.Stop);
  });

  it('a managed entry with timeout 5000 is set to 5; custom entries and order are untouched; a second run changes nothing', () => {
    installNoopCheckpoint();
    const custom: Hook = { type: 'command', command: 'node "/elsewhere/scope-coherence-collector.js"', timeout: 5000 };
    const other: Hook = { type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/claim-intercept.js"', timeout: 5000 };
    const postToolUse: Entry[] = [
      { matcher: 'Edit', hooks: [other, { type: 'command', command: CMD, timeout: 5000 }, custom] },
    ];
    expect(reconcile(migrator(), postToolUse)).toBe(true);
    const edit = postToolUse.find(e => e.matcher === 'Edit')!;
    expect(edit.hooks!.map(h => h.command)).toEqual([other.command, CMD, custom.command]);
    expect(edit.hooks![1].timeout).toBe(5);
    expect(edit.hooks![0].timeout).toBe(5000);
    expect(edit.hooks![2].timeout).toBe(5000);
    const snapshot = JSON.stringify(postToolUse);
    expect(reconcile(migrator(), postToolUse)).toBe(false);
    expect(JSON.stringify(postToolUse)).toBe(snapshot);
  });

  it('an install on the bare relative command form gets its timeout corrected, never a duplicate entry', () => {
    installNoopCheckpoint();
    const bare = 'node .instar/hooks/instar/scope-coherence-collector.js';
    const postToolUse: Entry[] = PostUpdateMigrator.SCOPE_COLLECTOR_MATCHERS.map(matcher => ({ matcher, hooks: [{ type: 'command', command: bare, timeout: 5000 }] }));
    expect(reconcile(migrator(), postToolUse)).toBe(true);
    for (const e of postToolUse) {
      expect(e.hooks!.length, e.matcher).toBe(1);
      expect(e.hooks![0]).toEqual({ type: 'command', command: bare, timeout: 5 });
    }
    const snapshot = JSON.stringify(postToolUse);
    expect(reconcile(migrator(), postToolUse)).toBe(false);
    expect(JSON.stringify(postToolUse)).toBe(snapshot);
  });

  it('an install on the flat v0.10.0 form (the hook on the matcher entry, legacy hooks path) is managed in place', () => {
    installNoopCheckpoint();
    const flat = 'node .instar/hooks/scope-coherence-collector.js';
    const postToolUse: Entry[] = [
      { matcher: 'Edit', command: flat, timeout: 5000 } as Entry,
      { matcher: 'Write', hooks: [{ type: 'command', command: 'node ${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/scope-coherence-collector.js', timeout: 5000 }] },
    ];
    expect(reconcile(migrator(), postToolUse)).toBe(true);
    const edit = postToolUse.filter(e => e.matcher === 'Edit');
    expect(edit).toHaveLength(1);
    expect((edit[0] as { timeout?: number }).timeout).toBe(5);
    expect(edit[0].hooks).toBeUndefined();
    const write = postToolUse.find(e => e.matcher === 'Write')!;
    expect(write.hooks).toHaveLength(1);
    expect(write.hooks![0].timeout).toBe(5);
    // The matchers that had nothing get the canonical managed entry.
    for (const m of ['Bash', 'Read', 'Skill']) {
      expect(postToolUse.find(e => e.matcher === m)!.hooks).toEqual([{ type: 'command', command: CMD, timeout: 5 }]);
    }
    const snapshot = JSON.stringify(postToolUse);
    expect(reconcile(migrator(), postToolUse)).toBe(false);
    expect(JSON.stringify(postToolUse)).toBe(snapshot);
  });

  it('through migrateSettings, a bare-form install ends with one managed entry per matcher at timeout 5, and a second run changes nothing', () => {
    seedOldScripts();
    const bare = 'node .instar/hooks/instar/scope-coherence-collector.js';
    writeSettings({ hooks: {
      ...oldSettings().hooks,
      PostToolUse: PostUpdateMigrator.SCOPE_COLLECTOR_MATCHERS.map(matcher => ({ matcher, hooks: [{ type: 'command', command: bare, timeout: 5000 }] })),
    } });
    const m = migrator();
    migrateHooks(m);
    migrateSettings(m);
    const s1 = readSettings();
    const entries = collectorEntries(s1.hooks.PostToolUse);
    expect(entries).toHaveLength(5);
    expect(entries.every(e => e.timeout === 5)).toBe(true);
    const first = fs.readFileSync(settingsPath(), 'utf-8');
    migrateSettings(m);
    expect(collectorEntries(readSettings().hooks.PostToolUse)).toEqual(entries);
    expect(JSON.stringify(readSettings().hooks.PostToolUse)).toBe(JSON.stringify(JSON.parse(first).hooks.PostToolUse));
  });

  it('a command pointing at instar\'s own collector script counts as managed; another script with the same name does not', () => {
    expect(PostUpdateMigrator.isScopeCollectorCommand(CMD)).toBe(true);
    expect(PostUpdateMigrator.isScopeCollectorCommand('node .instar/hooks/instar/scope-coherence-collector.js')).toBe(true);
    expect(PostUpdateMigrator.isScopeCollectorCommand('node ${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/scope-coherence-collector.js')).toBe(true);
    expect(PostUpdateMigrator.isScopeCollectorCommand('node .instar/hooks/scope-coherence-collector.js')).toBe(true);
    expect(PostUpdateMigrator.isScopeCollectorCommand('node "/elsewhere/scope-coherence-collector.js"')).toBe(false);
    expect(PostUpdateMigrator.isScopeCollectorCommand('node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/claim-intercept.js"')).toBe(false);
  });

  it('gated repair: with the Stop replacement failing, missing collector registrations stay absent', () => {
    seedOldScripts();
    writeSettings(oldSettings());
    const m = migrator();
    const real = m.replaceScopeHookAtomic.bind(m);
    vi.spyOn(m, 'replaceScopeHookAtomic').mockImplementation((dir, name, content) => {
      if (name === 'scope-coherence-checkpoint.js') throw new Error('injected');
      real(dir, name, content);
    });
    migrateHooks(m);
    migrateSettings(m);
    const s = readSettings();
    expect(collectorEntries(s.hooks.PostToolUse || [])).toEqual([]);
    expect(JSON.stringify(s.hooks.Stop)).toContain('scope-coherence-checkpoint.js');
  });

  it('through the update path, a successful no-op install lets migrateSettings add the entries', () => {
    seedOldScripts();
    writeSettings(oldSettings());
    const m = migrator();
    migrateHooks(m);
    migrateSettings(m);
    const s = readSettings();
    expect(collectorEntries(s.hooks.PostToolUse).length).toBe(5);
    expect(collectorEntries(s.hooks.PostToolUse).every(e => e.timeout === 5)).toBe(true);
    expect(JSON.stringify(s.hooks.Stop)).toContain('scope-coherence-checkpoint.js');
  });
});

describe('fresh install (before any migration)', () => {
  it('init on a non-default port gives a collector that reaches that port\'s active-job route, and both scripts exist', async () => {
    const hits: string[] = [];
    const srv = http.createServer((req, res) => {
      hits.push(req.url || '');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ active: true, job: { name: 'Port Probe', description: 'd' } }));
    });
    await new Promise<void>(r => srv.listen(0, () => r()));
    const port = (srv.address() as { port: number }).port;
    try {
      fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, projectName: 'scope-signal', enabledFrameworks: ['claude-code'] }));
      refreshHooksAndSettings(proj, stateDir);
      expect(read('scope-coherence-checkpoint.js')).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
      expect(read('scope-coherence-collector.js')).toContain(`localhost:${port}/context/active-job`);
      // Drive it to a reminder and confirm the lookup reached this server.
      const dir = path.join(stateDir, 'state', 'scope-coherence', 'local');
      fs.mkdirSync(dir, { recursive: true });
      const old = new Date(Date.now() - 10 * 60_000).toISOString();
      fs.writeFileSync(path.join(dir, `${sessionKey('fresh')}.json`), JSON.stringify({
        version: 2, implementationDepth: 25, lastScopeCheck: null, sessionDocsRead: [], lastImplementationTool: null,
        sessionStart: old, lastActivity: old, resetAt: null,
      }));
      const out = await new Promise<string>((resolve) => {
        const c = spawn('node', [path.join(hooksDir, 'scope-coherence-collector.js')], {
          env: { ...process.env, CLAUDE_PROJECT_DIR: proj, INSTAR_AGENT_HOME: '', INSTAR_SESSION_ID: '', TERM_PROGRAM: 'iTerm.app' },
        });
        let o = '';
        c.stdout.on('data', d => { o += d; });
        c.on('exit', () => resolve(o));
        c.stdin.end(JSON.stringify({ session_id: 'fresh', tool_name: 'Edit', tool_input: {} }));
      });
      expect(hits).toContain('/context/active-job');
      expect(JSON.parse(out).hookSpecificOutput.additionalContext).toContain('**Port Probe**');
      // init registers the collector with a 5-second timeout.
      const s = readSettings();
      expect(collectorEntries(s.hooks.PostToolUse).every(e => e.timeout === 5)).toBe(true);
    } finally { srv.closeAllConnections(); srv.close(); }
  });

  it('on a Codex-enabled install, the registered Codex Stop command resolves to the installed no-op script', () => {
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 4931, projectName: 'scope-signal', enabledFrameworks: ['claude-code', 'codex'] }));
    refreshHooksAndSettings(proj, stateDir);
    installCodexHooks(proj);
    const cfg = JSON.parse(fs.readFileSync(path.join(proj, '.codex', 'hooks.json'), 'utf-8'));
    const cmd: string = cfg.hooks.Stop[0].hooks.map((h: { command: string }) => h.command).find((c: string) => c.includes('scope-coherence-checkpoint.js'));
    expect(cmd).toBeTruthy();
    const m = /node\s+"?([^"\s]+scope-coherence-checkpoint\.js)"?/.exec(cmd);
    expect(m, cmd).toBeTruthy();
    const resolved = m![1].replace('${CLAUDE_PROJECT_DIR}', proj).replace('$CLAUDE_PROJECT_DIR', proj);
    const abs = path.isAbsolute(resolved) ? resolved : path.join(proj, resolved);
    expect(fs.readFileSync(abs, 'utf-8')).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
  });
});
