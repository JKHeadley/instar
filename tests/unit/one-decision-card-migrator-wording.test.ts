// safe-fs-allow: test file — tmpdir only.

/**
 * One Decision Card, Tier 1 work carried at Tier 2 because it touches
 * PostUpdateMigrator (Chief of Staff floor ruling, 2026-12-02):
 *   D-032  The dangerous-command guard told the agent to ask the user and then
 *          run the command on a yes. No code reads that yes, so the retried
 *          command is blocked again. The guard now says no reply lifts the block.
 *   D-099  The external-hog arm instruction sent the user to a dashboard screen
 *          that does not exist.
 * Both sides are pinned: the dead ask is gone, and the block itself is unchanged.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PostUpdateMigrator, EXTERNAL_HOG_CLAUDEMD_SECTION } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';

const REPO_ROOT = path.resolve(__dirname, '../..');
const dirs: string[] = [];
const tmp = (p: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); dirs.push(d); return d; };
afterEach(() => {
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/unit/one-decision-card-migrator-wording.test.ts' });
});

describe('D-032: the dangerous-command guard no longer asks for a yes nothing reads', () => {
  const migrated = (new PostUpdateMigrator({ stateDir: '/tmp/no-state', projectDir: '/tmp/no-proj', port: 4042, sessions: { claudePath: 'claude' } } as never) as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
  const template = fs.readFileSync(path.join(REPO_ROOT, 'src/templates/hooks/dangerous-command-guard.sh'), 'utf-8');
  const scripts: Record<string, string> = {};
  let dir: string;
  beforeAll(() => {
    // Shared by every test in this block, so it is removed in afterAll, not by the per-test cleanup.
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'odc-guard-'));
    for (const [name, body] of [['migrated', migrated], ['template', template]] as const) {
      scripts[name] = path.join(dir, `${name}.sh`);
      fs.writeFileSync(scripts[name], body, { mode: 0o755 });
    }
    // The copy a freshly created agent actually runs: init writes it inline.
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'odc-guard', port: 4343, safety: { level: 1 } }));
    refreshHooksAndSettings(dir, stateDir);
    scripts.init = path.join(stateDir, 'hooks', 'instar', 'dangerous-command-guard.sh');
  });
  afterAll(() => { if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/one-decision-card-migrator-wording.test.ts guard fixture' }); });
  const run = (script: string, command: string) => spawnSync('bash', [script, JSON.stringify({ command })], { cwd: dir, encoding: 'utf-8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });

  // A level-1 risky git command and a level-1 SQL one (the migrated copy keeps SQL in its own branch).
  // Built from parts so the strings never appear whole in this file.
  const RISKY = [['git', 'reset', '--hard', 'HEAD~1'].join(' '), 'psql -c "' + ['DR' + 'OP', 'TABLE', 'users'].join(' ') + '"'];

  describe.each(['init', 'migrated', 'template'])('%s guard', (name) => {
    // Each command runs once; the two checks below read the same result.
    const results = new Map<string, ReturnType<typeof run>>();
    beforeAll(() => { for (const command of RISKY) results.set(command, run(scripts[name], command)); });
    it.each(RISKY)('still blocks at level 1: %s', (command) => {
      const r = results.get(command)!;
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('BLOCKED: Potentially destructive');
    });
    it.each(RISKY)('no longer tells the agent to ask the user and run it on a yes: %s', (command) => {
      const r = results.get(command)!;
      expect(r.stderr).not.toMatch(/Ask the user whether to proceed/);
      expect(r.stderr).not.toMatch(/Once they confirm/);
      expect(r.stderr).toContain('No reply lifts this block');
      expect(r.stderr).toContain('never ask them to run it themselves');
      // The message must not send the agent to an equivalent command the patterns miss.
      expect(r.stderr).not.toMatch(/reach the same result/);
      expect(r.stderr).toContain('Do not reach the same effect another way');
      expect(r.stderr).toContain('changing the safety level, or editing this guard');
    });
  });

  it('no copy carries the old ask anywhere, including the inline copy fresh agents get from init', () => {
    const initSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/commands/init.ts'), 'utf-8');
    const start = initSrc.indexOf("'dangerous-command-guard.sh'), `#!/bin/bash");
    expect(start).toBeGreaterThan(-1);
    const initGuard = initSrc.slice(start, initSrc.indexOf('`, { mode: 0o75', start));
    for (const body of [migrated, template, initGuard]) {
      expect(body).not.toContain('Authorization required: Ask the user');
      expect(body).not.toContain('Once they confirm, YOU execute');
      expect(body).not.toContain('Ask the user for explicit confirmation');
    }
    // init's two level-1 branches (git/file and SQL) both carry the new text.
    expect(initGuard.split('No reply lifts this block').length - 1).toBe(2);
    expect(initGuard.split('Do not reach the same effect another way').length - 1).toBe(2);
  });
});

describe('D-099: the external-hog arm instruction points at nothing that does not exist', () => {
  const STALE = 'a matcher change forces a re-arm. NEVER ask the user to paste the PIN into chat — point them at the dashboard.';

  it('new agents: the section no longer sends the user to a dashboard screen', () => {
    const s = EXTERNAL_HOG_CLAUDEMD_SECTION(4040);
    expect(s).not.toContain('point them at the dashboard');
    expect(s).toContain('No dashboard screen arms it yet');
    expect(s).toContain('NEVER ask the user to paste the PIN into chat');
    expect(generateClaudeMd('test', 'Test', 4040, false)).not.toContain(STALE);
  });

  function run(projectDir: string) {
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4321, hasTelegram: false, projectName: 'test' });
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    (m as unknown as { migrateClaudeMd(r: typeof result): void }).migrateClaudeMd(result);
    return result;
  }

  it('existing agents: the stale sentence is replaced in place, once, idempotently', () => {
    const projectDir = tmp('odc-mig-');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    const claudeMd = path.join(projectDir, 'CLAUDE.md');
    fs.writeFileSync(claudeMd, `# CLAUDE.md\n\n### External-Hog Zombie Auto-Kill Sentinel\n- Arm: \`curl -X POST http://localhost:4040/external-hog/arm\`. Writes a marker; ${STALE}\n`);
    const r1 = run(projectDir);
    const after = fs.readFileSync(claudeMd, 'utf-8');
    expect(after).not.toContain(STALE);
    expect(after).toContain('No dashboard screen arms it yet');
    expect(r1.upgraded.some(u => u.includes('external-hog arm instruction'))).toBe(true);
    const r2 = run(projectDir);
    expect(r2.upgraded.some(u => u.includes('external-hog arm instruction'))).toBe(false);
    expect(fs.readFileSync(claudeMd, 'utf-8').split('No dashboard screen arms it yet').length - 1).toBe(1);
  });

  it('existing agents: the "only watching" answer no longer asks for an arm nothing offers', () => {
    const projectDir = tmp('odc-mig3-');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    const claudeMd = path.join(projectDir, 'CLAUDE.md');
    const staleWhen = '"why is it only watching?" → it ships watch-only; a real kill needs your PIN arm.';
    fs.writeFileSync(claudeMd, `# CLAUDE.md\n\n### External-Hog Zombie Auto-Kill Sentinel\n- When: ${staleWhen}\n`);
    run(projectDir);
    const after = fs.readFileSync(claudeMd, 'utf-8');
    expect(after).not.toContain('a real kill needs your PIN arm');
    expect(after).toContain('no screen offers that arm yet');
    expect(after).toContain('before saying whether it is armed');
    expect(after).not.toContain('so it stays watching');
    run(projectDir);
    expect(fs.readFileSync(claudeMd, 'utf-8')).toBe(after);
    expect(EXTERNAL_HOG_CLAUDEMD_SECTION(4040)).not.toContain('a real kill needs your PIN arm');
  });

  function runSafety(projectDir: string) {
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4321, hasTelegram: false, projectName: 'test' });
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    (m as unknown as { migrateSafetyContext(r: typeof result): void }).migrateSafetyContext(result);
    return result;
  }

  it('existing agents: the safety context file no longer says to ask the user at level 1, even with no CLAUDE.md', () => {
    const projectDir = tmp('odc-mig4-');
    const ctxDir = path.join(projectDir, '.instar', 'context');
    fs.mkdirSync(ctxDir, { recursive: true });
    // No CLAUDE.md at all (a Codex-only agent still runs this guard).
    const safety = path.join(ctxDir, 'safety.md');
    fs.writeFileSync(safety, '## Soft Blocks\n\n> At Safety Level 1 (default): ask user before running.\nAt Safety Level 1 (default): ask user before running.\r\nAt Safety Level 2 (autonomous): self-verify before running.\n');
    const r1 = runSafety(projectDir);
    const after = fs.readFileSync(safety, 'utf-8');
    // The stock line (CRLF here) is replaced; a quoted copy is left alone.
    expect(after.split('ask user before running').length - 1).toBe(1);
    expect(after).toContain('> At Safety Level 1 (default): ask user before running.');
    expect(after).toContain('the safety level and this guard are not yours to change; use a route that destroys nothing, or tell the user plainly what is blocked and why.\r\n');
    expect(after).toContain('At Safety Level 2 (autonomous): self-verify before running.');
    expect(r1.upgraded.some(u => u.startsWith('context/safety.md'))).toBe(true);
    expect(runSafety(projectDir).upgraded.some(u => u.startsWith('context/safety.md'))).toBe(false);
    expect(fs.readFileSync(safety, 'utf-8')).toBe(after);
  });

  it('the full migrate() runs the safety step, and new agents get the new line', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src/core/PostUpdateMigrator.ts'), 'utf-8');
    const body = src.slice(src.indexOf('  migrate(): MigrationResult {'), src.indexOf('  migrate(): MigrationResult {') + 600);
    expect(body).toContain('this.migrateSafetyContext(result);');
    const ctxSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/core/ContextHierarchy.ts'), 'utf-8');
    expect(ctxSrc).not.toContain('ask user before running');
    expect(ctxSrc).toContain('the safety level and this guard are not yours to change');
  });

  it('existing agents: an edited neighbouring sentence does not stop the fix, and the passkey pointer is untouched', () => {
    const projectDir = tmp('odc-mig5-');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    const claudeMd = path.join(projectDir, 'CLAUDE.md');
    const passkey = '- Passkey: PIN routes need the operator. NEVER ask the user to paste the PIN into chat — point them at the dashboard.';
    fs.writeFileSync(claudeMd, [
      '# CLAUDE.md', '', '### External-Hog Zombie Auto-Kill Sentinel',
      '- Arm: `curl -X POST http://localhost:4040/external-hog/arm`. My own note about re-arming. NEVER ask the user to paste the PIN into chat — point them at the dashboard.',
      passkey, '',
    ].join('\n'));
    run(projectDir);
    const after = fs.readFileSync(claudeMd, 'utf-8');
    expect(after).toContain('My own note about re-arming. No dashboard screen arms it yet, so never send the user to one; NEVER ask the user to paste the PIN into chat.');
    expect(after).toContain(passkey);
  });

  it('an agent without the stale sentence is left alone by this step', () => {
    const projectDir = tmp('odc-mig2-');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n');
    expect(run(projectDir).upgraded.some(u => u.includes('external-hog arm instruction'))).toBe(false);
  });
});
