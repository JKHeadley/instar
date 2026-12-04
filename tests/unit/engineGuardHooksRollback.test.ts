/**
 * Unit — the unregistered N+1 rollback step (docs/specs/engine-guard-hooks-agy-gemini.md §5):
 * acts only on this machine's record, keeps operator content, deletes Instar-only agy hook files
 * from listed homes and slot folders, and leaves follow-me homes alone.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { recordEngineGuardWrite } from '../../src/core/engineGuardHooks.js';
import { rollbackEngineGuardHooks, agySlotHomes } from '../../src/providers/adapters/engineGuardHooksRollback.js';
import { installGeminiHooks, geminiProjectSettingsPath } from '../../src/providers/adapters/gemini-cli/geminiGuardHooks.js';
import { agyHooksConfigPath, renderAgyHooksText } from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';

let tmp: string;
let agent: string;
let accounts: string;

function writeAgyHooks(home: string, extra: Record<string, unknown> = {}): void {
  fs.mkdirSync(path.dirname(agyHooksConfigPath(home)), { recursive: true });
  fs.writeFileSync(agyHooksConfigPath(home), JSON.stringify({ ...JSON.parse(renderAgyHooksText(process.execPath)), ...extra }));
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-rollback-')));
  agent = path.join(tmp, 'agent');
  accounts = path.join(tmp, 'accounts', 'agent');
  fs.mkdirSync(path.join(agent, '.instar'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'engineGuardHooksRollback.test:cleanup' });
});

describe('rollbackEngineGuardHooks', () => {
  it('removes Instar\'s Gemini group from recorded folders and keeps the operator\'s keys', () => {
    fs.mkdirSync(path.join(agent, '.gemini'), { recursive: true });
    fs.writeFileSync(geminiProjectSettingsPath(agent), JSON.stringify({ model: { name: 'kept' } }));
    installGeminiHooks(agent, { agentHome: agent, machineId: 'm1' });
    const r = rollbackEngineGuardHooks({ agentHome: agent, machineId: 'm1', bootListedWorkHomes: [], agyAccountFolder: accounts });
    expect(r.geminiCleaned).toEqual([geminiProjectSettingsPath(agent)]);
    expect(JSON.parse(fs.readFileSync(geminiProjectSettingsPath(agent), 'utf8'))).toEqual({ model: { name: 'kept' } });
  });

  it('acts only on this machine\'s record', () => {
    installGeminiHooks(agent, { agentHome: agent, machineId: 'other-machine' });
    const r = rollbackEngineGuardHooks({ agentHome: agent, machineId: 'm1', bootListedWorkHomes: [], agyAccountFolder: accounts });
    expect(r.geminiCleaned).toEqual([]);
    expect(fs.readFileSync(geminiProjectSettingsPath(agent), 'utf8')).toContain('instar-guards');
  });

  it('cleans a recorded folder\'s repository worktrees too', () => {
    SafeGitExecutor.execSync(['init', '-q'], { cwd: agent, operation: 'engineGuardHooksRollback.test:init' });
    installGeminiHooks(agent, { agentHome: agent, machineId: 'm1' });
    const r = rollbackEngineGuardHooks({ agentHome: agent, machineId: 'm1', bootListedWorkHomes: [], agyAccountFolder: accounts });
    expect(r.geminiCleaned).toContain(geminiProjectSettingsPath(agent));
    expect(r.failures).toEqual([]);
  });

  it('deletes Instar-only agy files from listed homes and slot folders, edits mixed ones, skips follow-me homes', () => {
    const listed = path.join(tmp, 'listed');
    const slotTools = path.join(accounts, 'antigravity-cli-1', 'tools');
    const mixed = path.join(tmp, 'mixed');
    const followMe = path.join(tmp, '.antigravity-followme-x', 'tools');
    for (const h of [listed, slotTools, followMe]) writeAgyHooks(h);
    writeAgyHooks(mixed, { theirs: { PreToolUse: [] } });
    recordEngineGuardWrite(agent, 'm1', { kind: 'agy-work-home', path: mixed });
    expect(agySlotHomes(accounts)).toContain(slotTools);

    const r = rollbackEngineGuardHooks({ agentHome: agent, machineId: 'm1', bootListedWorkHomes: [listed, followMe], agyAccountFolder: accounts });
    expect(fs.existsSync(agyHooksConfigPath(listed))).toBe(false);
    expect(fs.existsSync(agyHooksConfigPath(slotTools))).toBe(false);
    expect(Object.keys(JSON.parse(fs.readFileSync(agyHooksConfigPath(mixed), 'utf8')))).toEqual(['theirs']);
    expect(fs.existsSync(agyHooksConfigPath(followMe))).toBe(true);
    expect(r.skippedFollowMe).toEqual([followMe]);
  });

  it('never throws on an unparsable file and reports it', () => {
    const h = path.join(tmp, 'bad');
    fs.mkdirSync(path.dirname(agyHooksConfigPath(h)), { recursive: true });
    fs.writeFileSync(agyHooksConfigPath(h), '{x');
    const r = rollbackEngineGuardHooks({ agentHome: agent, machineId: 'm1', bootListedWorkHomes: [h], agyAccountFolder: accounts });
    expect(r.failures.map((f) => f.path)).toEqual([agyHooksConfigPath(h)]);
    expect(fs.existsSync(agyHooksConfigPath(h))).toBe(true);
  });

  it('is not registered in PostUpdateMigrator (written for the rollback release)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/PostUpdateMigrator.ts'), 'utf8');
    expect(src).not.toContain('rollbackEngineGuardHooks');
  });
});
