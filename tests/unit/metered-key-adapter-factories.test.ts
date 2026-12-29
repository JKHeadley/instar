/**
 * No paid API use, through both opt-in Claude adapter FACTORIES (Jobs' review of the spawn fix):
 * with a synthetic paid key in the server's own environment, and synthetic overrides from the caller,
 * the final tmux argv and child env carry the key only when config names it explicitly.
 * tmux and claude are never run: child_process is mocked and the argv captured.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const execOptions: Array<{ env?: NodeJS.ProcessEnv }> = [];

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const execFileMock = vi.fn();
  // oneShotCompletion promisifies execFile at load: mirror the real custom-promisify contract.
  (execFileMock as unknown as Record<symbol, unknown>)[Symbol.for('nodejs.util.promisify.custom')] =
    (_path: string, _args: string[], opts: { env?: NodeJS.ProcessEnv }) => {
      execOptions.push(opts);
      return Promise.resolve({ stdout: 'ok', stderr: '' });
    };
  return { ...actual, execFileSync: vi.fn(() => ''), execFile: execFileMock };
});

import { execFileSync } from 'node:child_process';
import { createAnthropicHeadlessAdapter } from '../../src/providers/adapters/anthropic-headless/index.js';
import { createAnthropicInteractivePoolAdapter } from '../../src/providers/adapters/anthropic-interactive-pool/index.js';
import { CapabilityFlag } from '../../src/providers/capabilities.js';

const AMBIENT = 'sk-ant-api03-SYNTHETIC-AMBIENT';
const OVERRIDE = 'sk-ant-api03-SYNTHETIC-OVERRIDE';
const EXPLICIT = 'sk-ant-api03-SYNTHETIC-EXPLICIT';
const OAUTH = 'sk-ant-oat01-SYNTHETIC-OAUTH';

/** Paid keys of other providers: neither adapter has a setting for them, so no session gets one. */
const OTHER_PAID_KEYS = ['XAI_API_KEY', 'GROK_DEPLOYMENT_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENROUTER_API_KEY'];

/** The values each `-e NAME=value` flag in a tmux argv gives NAME. */
function envFlags(argv: string[], name: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length - 1; i++) {
    if (argv[i] === '-e' && argv[i + 1].startsWith(`${name}=`)) out.push(argv[i + 1].slice(name.length + 1));
  }
  return out;
}

function newSessionArgv(): string[] {
  const call = vi.mocked(execFileSync).mock.calls.find((c) => (c[1] as string[])[0] === 'new-session');
  expect(call).toBeDefined();
  return call![1] as string[];
}

let saved: NodeJS.ProcessEnv;
beforeEach(() => {
  saved = { ...process.env };
  vi.mocked(execFileSync).mockClear();
  execOptions.length = 0;
  process.env.ANTHROPIC_API_KEY = AMBIENT;
  for (const key of OTHER_PAID_KEYS) process.env[key] = 'invented-other-paid-key';
  delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
});
afterEach(() => { process.env = saved; });

type HeadlessSession = { start: (o: { prompt: string; env?: Record<string, string> }) => Promise<unknown> };
type OneShot = { evaluate: (p: string) => Promise<unknown> };

describe('anthropic-headless factory: agentic session argv', () => {
  const start = async (cfg: Parameters<typeof createAnthropicHeadlessAdapter>[0], env?: Record<string, string>) => {
    const adapter = createAnthropicHeadlessAdapter(cfg);
    await (adapter.primitive(CapabilityFlag.AgenticSessionHeadless) as HeadlessSession).start({ prompt: 'p', env });
    return newSessionArgv();
  };

  it('blanks the key: the ambient key and a caller override never reach the session', async () => {
    const argv = await start({}, { ANTHROPIC_API_KEY: OVERRIDE, OTHER_SETTING: 'kept' });
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual(['']);
    expect(argv.join(' ')).not.toContain(AMBIENT);
    expect(argv.join(' ')).not.toContain(OVERRIDE);
    expect(envFlags(argv, 'OTHER_SETTING')).toEqual(['kept']);
  });

  it('uses the subscription token from the environment and blanks the key', async () => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = OAUTH;
    const argv = await start({}, { ANTHROPIC_API_KEY: OVERRIDE });
    expect(envFlags(argv, 'CLAUDE_CODE_OAUTH_TOKEN')).toEqual([OAUTH]);
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual(['']);
  });

  it('a paid key put in the subscription-token variable by mistake is not passed on', async () => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = AMBIENT;
    const argv = await start({});
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual(['']);
    expect(envFlags(argv, 'CLAUDE_CODE_OAUTH_TOKEN')).toEqual([]);
    expect(argv.join(' ')).not.toContain(AMBIENT);
  });

  it('sets the paid keys of other providers empty, also when the caller hands one over', async () => {
    const argv = await start({ credential: EXPLICIT }, Object.fromEntries(OTHER_PAID_KEYS.map((key) => [key, OVERRIDE])));
    for (const key of OTHER_PAID_KEYS) expect(envFlags(argv, key), key).toEqual(['']);
  });

  it('sets the key only when config names it explicitly, and a caller override still cannot replace it', async () => {
    const argv = await start({ credential: EXPLICIT }, { ANTHROPIC_API_KEY: OVERRIDE });
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual([EXPLICIT]);
    expect(argv.join(' ')).not.toContain(OVERRIDE);
  });
});

describe('anthropic-headless factory: one-shot child env', () => {
  const evaluate = async (cfg: Parameters<typeof createAnthropicHeadlessAdapter>[0]) => {
    const adapter = createAnthropicHeadlessAdapter(cfg);
    await (adapter.primitive(CapabilityFlag.OneShotCompletion) as OneShot).evaluate('hi');
    expect(execOptions).toHaveLength(1);
    return execOptions[0].env ?? {};
  };

  it('drops the ambient key from the child env', async () => {
    const env = await evaluate({});
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('a paid key put in the subscription-token variable by mistake is not passed on', async () => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = AMBIENT;
    const env = await evaluate({});
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(Object.values(env)).not.toContain(AMBIENT);
  });

  it('keeps a real subscription token from the environment', async () => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = OAUTH;
    const env = await evaluate({});
    expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBe(OAUTH);
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('sets the key only when config names it explicitly', async () => {
    const env = await evaluate({ credential: EXPLICIT });
    expect(env.ANTHROPIC_API_KEY).toBe(EXPLICIT);
  });
});

describe('anthropic-interactive-pool factory: pool session argv', () => {
  const spawn = async (cfg: Parameters<typeof createAnthropicInteractivePoolAdapter>[0]) => {
    const adapter = createAnthropicInteractivePoolAdapter({ poolSize: 1, canaryIntervalMs: 0, ...cfg });
    const pool = adapter.pool as unknown as { waitForReady: () => Promise<boolean>; canaryHasRunInCurrentLifetime: boolean; spawnOne: () => Promise<void> };
    pool.waitForReady = async () => true;
    pool.canaryHasRunInCurrentLifetime = true;
    await pool.spawnOne();
    return newSessionArgv();
  };

  it('blanks the key: the ambient key never reaches the session', async () => {
    const argv = await spawn({});
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual(['']);
    expect(argv.join(' ')).not.toContain(AMBIENT);
  });

  it('uses the subscription token from the environment and blanks the key', async () => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = OAUTH;
    const argv = await spawn({});
    expect(envFlags(argv, 'CLAUDE_CODE_OAUTH_TOKEN')).toEqual([OAUTH]);
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual(['']);
  });

  it('a paid key put in the subscription-token variable by mistake is not passed on', async () => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = AMBIENT;
    const argv = await spawn({});
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual(['']);
    expect(envFlags(argv, 'CLAUDE_CODE_OAUTH_TOKEN')).toEqual([]);
    expect(argv.join(' ')).not.toContain(AMBIENT);
  });

  it('sets the paid keys of other providers empty', async () => {
    const argv = await spawn({ credential: EXPLICIT });
    for (const key of OTHER_PAID_KEYS) expect(envFlags(argv, key), key).toEqual(['']);
  });

  it('sets the key only when config names it explicitly', async () => {
    const argv = await spawn({ credential: EXPLICIT });
    expect(envFlags(argv, 'ANTHROPIC_API_KEY')).toEqual([EXPLICIT]);
    expect(argv.join(' ')).not.toContain(AMBIENT);
  });
});
