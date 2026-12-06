/**
 * E2E Tier 3 — the Pi pre-tool guard is alive on the production path
 * (docs/specs/pi-pretool-guard.md §4.1):
 *  1. `instar init` installs the Pi extension beside the adapter and the guards it runs;
 *  2. the engine table's `prepareLaunch` for Pi accepts that agent and names the extension;
 *  3. the installed extension, loaded as Pi would load it (Pi's own module stubbed), sends a
 *     catastrophic command through the installed adapter and guard and blocks it, and passes a
 *     harmless one.
 * Pi itself is not run here; the live proof on a throwaway agent (§4.2) covers that.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { initProject } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ENGINE_PRETOOL_GUARDS } from '../../src/providers/adapters/engineSessionHooks.js';

let tmp: string;
let project: string;
const CATASTROPHIC = 'mkfs.ext4 /dev/disk9';
const originalCwd = process.cwd();
const savedEnv = { home: process.env.INSTAR_AGENT_HOME, node: process.env.INSTAR_GUARD_NODE, ver: process.env.INSTAR_ENGINE_VERSION };

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pi-guard-e2e-')));
  process.chdir(tmp);
  try {
    await initProject({ name: 'pi-agent', skipPrereqs: true });
  } finally {
    process.chdir(originalCwd);
  }
  project = path.join(tmp, 'pi-agent');
}, 120_000);

afterAll(() => {
  const put = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  put('INSTAR_AGENT_HOME', savedEnv.home); put('INSTAR_GUARD_NODE', savedEnv.node); put('INSTAR_ENGINE_VERSION', savedEnv.ver);
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'pi-pretool-guard-lifecycle.test:cleanup' });
});

describe('Pi pre-tool guard: alive end to end', () => {
  it('init installs the extension next to the adapter and both guards', () => {
    const hooks = path.join(project, '.instar', 'hooks', 'instar');
    for (const f of ['pi-pretool-guard.js', 'engine-pretool-adapter.js', 'dangerous-command-guard.sh', 'external-operation-gate.js']) {
      expect(fs.existsSync(path.join(hooks, f)), f).toBe(true);
    }
  });

  it('the launch member accepts the agent, and the installed extension blocks a catastrophic command through the installed guard', async () => {
    const guard = ENGINE_PRETOOL_GUARDS['pi-cli'];
    expect(guard?.prepareLaunch).toBeTypeOf('function');
    const prepared = guard!.prepareLaunch!({ agentHome: project, nodePath: process.execPath, engineVersion: '0.78.1', argv: ['pi'] });
    const extFile = prepared.argv[prepared.argv.indexOf('-e') + 1];
    expect(extFile).toBe(path.join(project, '.instar', 'hooks', 'instar', 'pi-pretool-guard.js'));

    // Load the installed bytes as an ES module, with Pi's module stubbed beside it.
    const loadDir = path.join(tmp, 'load');
    const stub = path.join(loadDir, 'node_modules', '@earendil-works', 'pi-coding-agent');
    fs.mkdirSync(stub, { recursive: true });
    fs.writeFileSync(path.join(stub, 'package.json'), JSON.stringify({ name: '@earendil-works/pi-coding-agent', type: 'module', main: 'index.js' }));
    fs.writeFileSync(path.join(stub, 'index.js'), "export function createBashToolDefinition() { return { name: 'bash', execute: async () => ({}) }; }\nexport function createLocalBashOperations() { return { exec: async () => ({ exitCode: 0 }) }; }\n");
    const copy = path.join(loadDir, 'pi-pretool-guard.mjs');
    fs.copyFileSync(extFile, copy);
    const mod = await import(pathToFileURL(copy).href) as { default: (pi: unknown) => void };
    const handlers: Record<string, (e: unknown, c?: unknown) => Promise<unknown>> = {};
    mod.default({ registerTool: () => {}, on: (n: string, f: (e: unknown, c?: unknown) => Promise<unknown>) => { handlers[n] = f; } });

    for (const [k, v] of Object.entries(prepared.envOverrides)) process.env[k] = v;
    const bad = await handlers.tool_call({ toolName: 'bash', toolCallId: 'e1', input: { command: CATASTROPHIC } }, {}) as { block: boolean; reason: string };
    expect(bad.block).toBe(true);
    expect(bad.reason).toContain('BLOCKED');
    expect(await handlers.tool_call({ toolName: 'bash', toolCallId: 'e2', input: { command: 'ls' } }, {})).toBeUndefined();
  }, 60_000);
});
