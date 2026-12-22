/**
 * Wiring integrity — the engine pre-tool guards (docs/specs/engine-guard-hooks-agy-gemini.md
 * §2.3, §2.4, §2.7, §4.1): the per-engine table entries are present and delegate to the real
 * writers (not no-ops), and every call site the spec names calls through the table.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ENGINE_PRETOOL_GUARDS } from '../../src/providers/adapters/engineSessionHooks.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { agyHooksConfigPath } from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let tmp: string;
let agent: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-wiring-')));
  agent = path.join(tmp, 'agent');
  fs.mkdirSync(path.join(agent, '.instar', 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), '//', { mode: 0o755 });
});
afterEach(() => SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'engine-guard-hooks-wiring.test:cleanup' }));

describe('per-engine table', () => {
  it('has an Antigravity entry that writes the work-home hook', () => {
    const g = ENGINE_PRETOOL_GUARDS['antigravity-cli'];
    expect(g?.prepareWorkHome).toBeTypeOf('function');
    expect(g?.refreshWorkHomes).toBeTypeOf('function');
    const home = path.join(tmp, 'tools');
    fs.mkdirSync(home);
    expect(g!.prepareWorkHome(home, { agentHome: agent, nodePath: process.execPath }).state).toBe('written');
    expect(fs.existsSync(agyHooksConfigPath(home))).toBe(true);
    expect(g!.refreshWorkHomes([home], { agentHome: agent, nodePath: process.execPath })).toEqual([{ home, state: 'unchanged' }]);
  });

  it('engines without a different hook contract, and Gemini CLI until its own change, have no entry', () => {
    expect(ENGINE_PRETOOL_GUARDS['claude-code']).toBeUndefined();
    expect(ENGINE_PRETOOL_GUARDS['codex-cli']).toBeUndefined();
    expect(ENGINE_PRETOOL_GUARDS['gemini-cli']).toBeUndefined();
  });
});

describe('call sites', () => {
  const sm = read('src/core/SessionManager.ts');
  const wiring = read('src/commands/antigravityWiring.ts');

  it('SessionManager writes the work-home hook at both the job and interactive spawn', () => {
    expect(sm.match(/this\.ensureEngineWorkHomeHooks\(/g)?.length).toBe(2);
  });

  it('SessionManager has no engine-name branch for the guards (table only)', () => {
    const block = sm.slice(sm.indexOf('private ensureEngineWorkHomeHooks'), sm.indexOf('private ensureEngineWorkHomeHooks') + 2500);
    expect(block).not.toMatch(/'gemini-cli'|'antigravity-cli'/);
  });

  it('the agy boot refresh writes the hooks through the table', () => {
    expect(wiring).toContain('refreshWorkHomes(homes');
  });
});
