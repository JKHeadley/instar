/**
 * Unit — runAgyOneShot against a stand-in agy (tests/helpers/fakeAgy.ts) that
 * reproduces the measured agy 1.5.21 headless shapes. Real spawns, real
 * stdin, real env — only the binary is a stand-in, so no allowance is spent.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AGY_ONESHOT_KILL_GRACE_MS, parseAgySelectedModel, runAgyOneShot } from '../../src/providers/adapters/antigravity-cli/transport/agyOneShot.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { getHostSpawnSemaphore, _resetHostSpawnSemaphoreForTest } from '../../src/core/hostSpawnSemaphore.js';
import { makeSignedInAgyHome, setFakeAgyControl, writeFakeAgy } from '../helpers/fakeAgy.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-oneshot-test-'));
const slotHome = path.join(root, 'spawn-cap-home');
let restoreHome: (() => void) | undefined;

beforeAll(() => {
  // Exercise the real spawn cap without competing with the machine's live sessions.
  const homedir = vi.spyOn(os, 'homedir').mockReturnValue(slotHome);
  restoreHome = () => homedir.mockRestore();
  _resetHostSpawnSemaphoreForTest();
  expect(getHostSpawnSemaphore().status().holdersPath)
    .toBe(path.join(slotHome, '.instar', 'host-spawn-holders.json'));
});

afterAll(() => {
  restoreHome?.();
  _resetHostSpawnSemaphoreForTest();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'agy-oneshot-test-cleanup' });
});
const bin = writeFakeAgy(root);
const home = makeSignedInAgyHome(root);
const cwd = path.join(root, 'work');
fs.mkdirSync(cwd, { recursive: true });
const record = path.join(root, 'record.txt');

const AUTH_TOKEN_VALUE = 'instar-auth-token-value-that-must-not-reach-a-review';
const ARBITRARY_VALUE = 'metered-value-under-an-arbitrary-name';

function run(mode: string, extra: Partial<Parameters<typeof runAgyOneShot>[0]> = {}) {
  // D74: a review-lane child carries no INSTAR_* variables, so the stand-in is steered by its control file.
  setFakeAgyControl(root, { mode, record });
  return runAgyOneShot({
    bin,
    home,
    cwd,
    prompt: 'Review the spec. -- with a leading-dash line\n--mode auto',
    mode: 'plan',
    sandbox: true,
    model: 'gemini-4-neon-high',
    jsonSchema: '{"type":"object"}',
    timeoutSec: 30,
    logFile: path.join(root, 'logs', `${mode}-${Date.now()}.log`),
    baseEnv: { ...process.env, INSTAR_AUTH_TOKEN: AUTH_TOKEN_VALUE, GEMINI_API_KEY: 'should-never-arrive', ZZ_ARBITRARY: ARBITRARY_VALUE },
    ...extra,
  });
}

beforeEach(() => {
  if (fs.existsSync(record)) SafeFsExecutor.safeUnlinkSync(record, { operation: "agy-oneshot-test-reset-record" });
});

describe('runAgyOneShot', () => {
  it('ok: parses structured output, usage and the selected-model label', async () => {
    const r = await run('ok');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.structuredOutput).toEqual({ findings: '1. Section 2 contradicts section 4.', verdict: 'MINOR ISSUES' });
    expect(r.usage?.totalTokens).toBe(120);
    expect(r.selectedModelLabel).toBe('Gemini 4 Neon (High)');
    expect(r.conversationId).toBe('c1');
  });

  it('runs with HOME = the signed-in home, metered keys stripped, prompt on STDIN (not argv), cwd = workspace', async () => {
    await run('ok');
    const rec = fs.readFileSync(record, 'utf8');
    expect(rec).toContain(`HOME:${home}`);
    expect(rec).toContain('GEMINI_API_KEY_SET:\n');
    expect(rec).toContain('AUTOUPDATE:true');
    expect(rec).toContain(`CWD:${fs.realpathSync(cwd)}`);
    const argsLine = rec.split('\n').find((l) => l.startsWith('ARGS:'))!;
    expect(argsLine).not.toContain('Review the spec');
    expect(argsLine).toContain('--input-format stream-json');
    expect(argsLine).toContain('--mode plan ');
    expect(argsLine).toContain(' --sandbox ');
    const stdinLine = rec.split('\n').find((l) => l.startsWith('STDIN:'))!;
    expect(JSON.parse(stdinLine.slice('STDIN:'.length)).message.content[0].text).toContain('Review the spec');
  });

  it.each([
    ['quota', 'quota-exhausted'],
    ['auth', 'auth-required'],
    ['timeout', 'timeout'],
    ['badmodel', 'invalid-args'],
    ['denied', 'denied-actions'],
    ['empty', 'empty'],
    ['garbage', 'unparseable'],
  ])('%s → ok:false kind %s (never a pass)', async (mode, kind) => {
    const r = await run(mode);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.kind).toBe(kind);
  });

  it('refuses a home with no login BEFORE spawning (agy would wait 60 s for a pasted code)', async () => {
    const r = await run('ok', { home: path.join(root, 'empty-home') });
    expect(r).toMatchObject({ ok: false, kind: 'auth-required' });
    expect(fs.existsSync(record)).toBe(false);
  });

  it('launch-blocked (no output, no exit, no CPU) is not-installed and the process is killed (spec §7 row 4)', async () => {
    const t0 = Date.now();
    const r = await run('hang', { launchProbeMs: 300, readCpuSeconds: async () => 0 });
    expect(r).toMatchObject({ ok: false, kind: 'not-installed' });
    expect(Date.now() - t0).toBeLessThan(10_000);
  });

  it('CONTROL: a silent run that IS using CPU is not classified at the probe (it waits for its timeout)', async () => {
    // The outer kill comes 15 s after agy's own time limit. Only that one timer is cut short here (to 1 s,
    // well past the 300 ms probe); the process, the probe and the kill stay real.
    const killAfterMs = 1_000 + AGY_ONESHOT_KILL_GRACE_MS;
    const realTimeout = globalThis.setTimeout;
    const timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: (...args: unknown[]) => void, delay?: number, ...args: unknown[]) =>
      realTimeout(callback, delay === killAfterMs ? 1_000 : delay, ...args)) as typeof setTimeout);
    try {
      const r = await run('hang', { launchProbeMs: 300, readCpuSeconds: async () => 5, timeoutSec: 1 });
      expect(timers.mock.calls.filter(([, delay]) => delay === killAfterMs)).toHaveLength(1);
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.kind).toBe('timeout');
    } finally {
      timers.mockRestore();
    }
  }, 30_000);

  it('passes useG1Credits=false on every run (no paid credit overflow)', async () => {
    await run('ok');
    const argsLine = fs.readFileSync(record, 'utf8').split('\n').find((l) => l.startsWith('ARGS:'))!;
    // plan + sandbox review run: one merged settings object (D44 review pins + no overflow).
    expect(argsLine).toContain('--settings {"useG1Credits":false,"enableTerminalSandbox":true,"trustedWorkspaces":[]}');
  });

  it('a missing binary is not-installed', async () => {
    const r = await run('ok', { bin: path.join(root, 'no-such-agy') });
    expect(r).toMatchObject({ ok: false, kind: 'not-installed' });
  });
});

describe('parseAgySelectedModel', () => {
  it('takes the LAST selection line', () => {
    const r = 'I1201 20:58:44.1 1 model_config_manager.go:375] ';
    const log = `x label="Gemini 4 Neon (Low)"\n${r}Propagating selected model override to backend: label="Gemini 4 Neon (Low)"\n` +
      `${r}Propagating selected model override to backend: label="Gemini 4 Carbon (High)"\n` +
      // D70: an unprefixed (tool output) line is ignored.
      'Propagating selected model override to backend: label="Spoofed"\n';
    expect(parseAgySelectedModel(log)).toBe('Gemini 4 Carbon (High)');
    expect(parseAgySelectedModel('')).toBeNull();
  });
});

describe('D74 / D25: what reaches a review-lane agy child (by value)', () => {
  const envLine = () => fs.readFileSync(record, 'utf8').split('\n').find((l) => l.startsWith('ENV:'))!;
  it('review (default): no INSTAR_* value (the auth token never arrives) and no non-allowlisted key', async () => {
    await run('ok');
    const env = envLine();
    expect(env).not.toContain(AUTH_TOKEN_VALUE);
    expect(env).not.toMatch(/\bINSTAR_/);
    expect(env).not.toContain(ARBITRARY_VALUE);
    expect(env).not.toContain('should-never-arrive');
    expect(env).toContain(`HOME=${home}`);
  });

  it('work purpose keeps the INSTAR_* session variables (Claude/Codex parity)', async () => {
    await run('ok', { envPurpose: 'work' });
    const env = envLine();
    expect(env).toContain(`INSTAR_AUTH_TOKEN=${AUTH_TOKEN_VALUE}`);
    expect(env).not.toContain(ARBITRARY_VALUE);
  });
});
