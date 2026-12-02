/**
 * Private prompt and message text must never reach a log line, an error report or a degradation
 * report (upgrades/next/prompt-text-leaks.md).
 *
 * A failed `execFile` call's message is "Command failed: <the whole command line>\n<stderr>", and
 * its `cmd`/`stderr`/`stdout` fields repeat the same. For `tmux send-keys -l -- <text>` the
 * command line IS the prompt or the user's message; for `codex exec` the prompt is a positional
 * argument; for `tmux new-session` it carries the login credential. Every path below copied that
 * text into console output or DegradationReporter (which forwards to feedback).
 *
 * Each test puts a synthetic marker in the prompt/message AND in stderr/stdout/cmd/cause, then
 * asserts the marker appears nowhere in the error, the report or the console. Each assertion fails
 * against the pre-fix code, which copied `err.message` (or the raw reason) verbatim.
 *
 * Behaviour that callers parse is pinned alongside: the breaker still opens for the parsed
 * retry-after window, a rate-limited provider error still surfaces as RateLimitError, and the
 * argv-ceiling narration still reads "command too long".
 */

import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspect } from 'node:util';

import { runPrompt } from '../../src/providers/adapters/anthropic-interactive-pool/promptRunner.js';
import { runEmptyPromptCanary } from '../../src/providers/adapters/anthropic-interactive-pool/canary/emptyPromptCanary.js';
import { InteractivePool, type PoolSession } from '../../src/providers/adapters/anthropic-interactive-pool/pool.js';
import { configFromEnv, type InteractivePoolConfig } from '../../src/providers/adapters/anthropic-interactive-pool/config.js';
import { AnthropicSubscriptionRouter, type SubscriptionDegradeInfo, type SubscriptionRouteInfo } from '../../src/core/AnthropicSubscriptionRouter.js';
import { UnjustifiedStopGate, type EvaluateInput } from '../../src/core/UnjustifiedStopGate.js';
import { IntelligenceRouter, type ComponentFrameworksConfig, type RouterDegradeInfo } from '../../src/core/IntelligenceRouter.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import { LlmCircuitBreaker, RateLimitError, classifyTripCause } from '../../src/core/LlmCircuitBreaker.js';
import { CircuitBreakingIntelligenceProvider } from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { CodexCliIntelligenceProvider } from '../../src/core/CodexCliIntelligenceProvider.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { classifyLlmError, isLlmErrorClass } from '../../src/core/llmErrorClass.js';
import {
  safeErrorDetail,
  describeFailureSafely,
  classifyTmuxFailure,
  execFailureWithoutCommand,
} from '../../src/core/safeErrorDetail.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createTempProject, type TempProject } from '../helpers/setup.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';

const PROMPT_MARKER = 'PRIVATE-PROMPT-MARKER-91c4';
const STDERR_MARKER = 'STDERR-ECHO-MARKER-2b7e';
const STDOUT_MARKER = 'STDOUT-ECHO-MARKER-5d10';
const CMD_MARKER = 'CMD-LINE-MARKER-a83f';
const CAUSE_MARKER = 'CAUSE-TEXT-MARKER-66e2';
const PATH_MARKER = '/Users/someone/private-path-marker-0c9d';
const MARKERS = [PROMPT_MARKER, STDERR_MARKER, STDOUT_MARKER, CMD_MARKER, CAUSE_MARKER, PATH_MARKER];

/** Everything an error, report or log line could carry, rendered as one string. */
function dump(value: unknown): string {
  return typeof value === 'string' ? value : inspect(value, { depth: 12, showHidden: true, breakLength: Infinity });
}

function expectNoMarkers(value: unknown): void {
  const text = dump(value);
  for (const m of MARKERS) expect(text).not.toContain(m);
}

/**
 * The exact shape Node gives a failed execFile call whose argv carried the prompt, plus a cause
 * that carries text too. `bin` names the provider binary.
 */
function execFailure(bin: string, extra: Partial<{ code: unknown; signal: string | null; killed: boolean }> = {}): Error {
  const cmd = `${bin} -p ${PROMPT_MARKER} ${CMD_MARKER} ${PATH_MARKER}`;
  return Object.assign(new Error(`Command failed: ${cmd}\nline two of the prompt ${PROMPT_MARKER}\n${STDERR_MARKER}`), {
    code: 1,
    signal: null,
    killed: false,
    cmd,
    stderr: `${STDERR_MARKER} ${PROMPT_MARKER}`,
    stdout: `${STDOUT_MARKER} ${PROMPT_MARKER}`,
    cause: new Error(`${CAUSE_MARKER} ${PROMPT_MARKER}`),
    ...extra,
  });
}

/**
 * The messages each provider family actually throws (or threw before its own fix), each carrying
 * the markers. A sink must strip every one of them.
 */
const PROVIDER_ERRORS: Array<[string, () => Error]> = [
  ['claude (claude -p)', () => Object.assign(new Error(`Claude CLI error: Command failed (exit code 1) — ${STDERR_MARKER} ${PROMPT_MARKER}`), { cause: new Error(CAUSE_MARKER) })],
  ['claude raw exec failure', () => execFailure('claude')],
  ['codex (codex exec)', () => new Error(`Codex CLI error: Command failed: codex exec ${PROMPT_MARKER} ${CMD_MARKER}\n — ${STDERR_MARKER}`)],
  ['codex exec --json', () => new Error(`Codex CLI error (exec --json, exit 1) — ${STDERR_MARKER} — last event: ${STDOUT_MARKER} ${PROMPT_MARKER}`)],
  ['gemini', () => new Error(`Gemini CLI exited 1 — ${STDERR_MARKER} ${PROMPT_MARKER} ${PATH_MARKER}`)],
  ['pi', () => Object.assign(new Error(`pi CLI error: ${STDERR_MARKER} ${PROMPT_MARKER}`), { stderr: STDERR_MARKER, stdout: STDOUT_MARKER })],
  ['interactive pool (pre-fix send failure)', () => Object.assign(new Error(`Failed to send prompt: Command failed: /opt/homebrew/bin/tmux send-keys -t =instar-pool-aip: -l -- ${PROMPT_MARKER}\n${STDERR_MARKER}`), { cause: execFailure('tmux') })],
  ['grok / other non-Error throw', () => `${PROMPT_MARKER} ${STDERR_MARKER}` as unknown as Error],
];

// ── Fake tmux binaries (real subprocesses, real execFile errors) ─────────────────────────────

let binDir: string;
let echoingTmux: string;
let goneTmux: string;
let tooLongTmux: string;

beforeAll(() => {
  binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-text-leaks-'));
  // Repeats every argument on stderr and stdout, the worst case for a leak.
  echoingTmux = path.join(binDir, 'tmux-echo');
  fs.writeFileSync(echoingTmux, `#!/bin/sh\necho "${STDERR_MARKER} $*" >&2\necho "${STDOUT_MARKER} $*"\nexit 1\n`, { mode: 0o755 });
  // What tmux prints when the pool session's REPL has exited and tmux closed the session.
  goneTmux = path.join(binDir, 'tmux-gone');
  fs.writeFileSync(goneTmux, `#!/bin/sh\necho "can't find session: $* ${STDERR_MARKER}" >&2\nexit 1\n`, { mode: 0o755 });
  // The 2026-08-04 argv-ceiling failure.
  tooLongTmux = path.join(binDir, 'tmux-too-long');
  fs.writeFileSync(tooLongTmux, `#!/bin/sh\necho "command too long" >&2\nexit 1\n`, { mode: 0o755 });
});

afterAll(() => {
  SafeFsExecutor.safeRmSync(binDir, { recursive: true, force: true, operation: 'tests/unit/prompt-text-leaks.test.ts:afterAll' });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function poolConfig(tmuxPath: string, extra: Partial<InteractivePoolConfig> = {}): InteractivePoolConfig {
  return {
    ...configFromEnv({}),
    tmuxPath,
    poolSize: 1,
    canaryIntervalMs: 0,
    maxIdleMinutes: 0,
    stabilitySeconds: 0,
    maxPromptWaitSeconds: 1,
    ...extra,
  };
}

const fakePool = { capturePane: async () => '' } as unknown as InteractivePool;
const session = (name = `instar-pool-aip-${CMD_MARKER}`): PoolSession => ({
  id: 'aip-test', tmuxName: name, state: 'busy', messageCount: 0, spawnedAt: Date.now(), lastUsedAt: Date.now(),
});

// ── 1. Interactive pool: prompt delivery, session spawn, canary ──────────────────────────────

describe('interactive pool — a failed tmux send never carries the prompt', () => {
  it('runPrompt: the thrown error (message, cause, every field) has no prompt, stderr or stdout text', async () => {
    let caught: unknown;
    try {
      await runPrompt(fakePool, session(), `judge this: ${PROMPT_MARKER} ${PATH_MARKER}`, poolConfig(echoingTmux));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toMatch(/^Failed to send prompt to pool session: tmux error \(exit code 1\)$/);
    expectNoMarkers(caught);
  });

  it('runPrompt: a closed pool session reads as "session not found" (the fallback cause, as a fixed label)', async () => {
    const err = await runPrompt(fakePool, session(), PROMPT_MARKER, poolConfig(goneTmux)).catch((e) => e);
    expect((err as Error).message).toBe('Failed to send prompt to pool session: tmux session not found (exit code 1)');
    expectNoMarkers(err);
  });

  it('runPrompt: the argv-ceiling failure still narrates as "command too long" (breaker narration preserved)', async () => {
    const err = await runPrompt(fakePool, session(), PROMPT_MARKER, poolConfig(tooLongTmux)).catch((e) => e);
    expect((err as Error).message).toContain('tmux command too long');
    expect(classifyTripCause((err as Error).message)).toMatch(/argv ceiling/);
    // A send failure never reads as a rate limit, whatever the prompt said.
    expect(classifyLlmError(err)).toBe('cli-exit');
    expectNoMarkers(err);
  });

  it('runPrompt: a prompt that talks about quotas does not make a send failure look rate-limited', async () => {
    const err = await runPrompt(fakePool, session(), `${PROMPT_MARKER} usage limit reached, quota exceeded, 429`, poolConfig(echoingTmux)).catch((e) => e);
    expect(classifyLlmError(err)).not.toBe('rate-limit');
    expectNoMarkers(err);
  });

  it('pool start: a failed tmux new-session does not repeat the credential or argv', async () => {
    const pool = new InteractivePool(poolConfig(echoingTmux, {
      credential: `test-credential-${CMD_MARKER}`,
      workingDirectory: PATH_MARKER,
    }));
    const err = await pool.start().catch((e) => e);
    await pool.shutdown();
    expect((err as Error).message).toMatch(/^Failed to spawn pool session: tmux error \(exit code 1\)$/);
    expectNoMarkers(err);
  });

  it('empty-prompt canary: a failed send gives a report reason with no stderr or session text', async () => {
    const result = await runEmptyPromptCanary(fakePool, session(), poolConfig(echoingTmux), { waitMs: 0 });
    expect(result.status).toBe('fail');
    expect(result.message).toBe('canary failed at send-keys: tmux error (exit code 1)');
    expectNoMarkers(result);
  });
});

// ── 2. AnthropicSubscriptionRouter: onDegrade / onRoute ──────────────────────────────────────

describe('AnthropicSubscriptionRouter — the fallback report never carries the error text', () => {
  const failing = (make: () => Error): IntelligenceProvider => ({ evaluate: async () => { throw make(); } });
  const ok = (answer: string): IntelligenceProvider => ({ evaluate: async () => answer });

  for (const [name, make] of PROVIDER_ERRORS) {
    for (const primary of ['subscription-pool', 'sdk-credit'] as const) {
      it(`${name}: primary ${primary} fails → degrade + route reasons are fixed labels`, async () => {
        const degrades: SubscriptionDegradeInfo[] = [];
        const routes: SubscriptionRouteInfo[] = [];
        const router = new AnthropicSubscriptionRouter({
          headless: primary === 'sdk-credit' ? failing(make) : ok('headless:ok'),
          pool: primary === 'subscription-pool' ? failing(make) : ok('pool:ok'),
          mode: 'auto',
          readSdkCredit: async () => (primary === 'sdk-credit'
            ? { remainingUsd: 150, totalUsd: 200, resetsAt: '2026-12-01T00:00:00Z', overageEnabled: false }
            : null),
          onDegrade: (i) => degrades.push(i),
          onRoute: (i) => routes.push(i),
        });
        const answer = await router.evaluate(`prompt ${PROMPT_MARKER}`, { attribution: { component: 'PromptGate' } });
        expect(answer).toBe(primary === 'sdk-credit' ? 'pool:ok' : 'headless:ok'); // fallback unchanged
        expect(degrades).toHaveLength(1);
        expect(degrades[0]!.reason).toMatch(/^class [a-z-]+/);
        expect(isLlmErrorClass(degrades[0]!.reason.match(/^class ([a-z-]+)/)![1])).toBe(true);
        expectNoMarkers(degrades);
        expectNoMarkers(routes);
      });
    }
  }
});

// ── 3. UnjustifiedStopGate: llmUnavailable detail ────────────────────────────────────────────

function stopInput(): EvaluateInput {
  return {
    evidenceMetadata: {
      artifacts: [{ path: `${PATH_MARKER}/plan.md`, introducingCommit: 'abc123', latestCommit: 'abc123', createdThisSession: false, modifiedThisSession: false }],
      signals: { mentionsContext: true },
      sessionStartTs: 1_700_000_000_000,
    },
    untrustedContent: {
      stopReason: `stopping because ${PROMPT_MARKER}`,
      recentTurns: [{ source: 'agent', text: `conversation excerpt ${PROMPT_MARKER}` }],
    },
  };
}

describe('UnjustifiedStopGate — a failed CLI call never copies the evaluator prompt into the report', () => {
  for (const [name, make] of PROVIDER_ERRORS) {
    it(`${name}: llmUnavailable detail is a fixed description`, async () => {
      // The provider echoes the prompt it was given into its error, as a failed execFile does.
      const intel: IntelligenceProvider = {
        evaluate: async (prompt: string) => {
          const err = make();
          if (err instanceof Error) err.message += `\n${prompt}`;
          throw err;
        },
      };
      const gate = new UnjustifiedStopGate({ intelligence: intel });
      const out = await gate.evaluate(stopInput());
      expect(out.ok).toBe(false);
      if (!out.ok) {
        expect(out.failure.kind).toBe('llmUnavailable');
        expect(out.failure.detail).toMatch(/^provider call failed \(class [a-z-]+/);
        expectNoMarkers(out.failure);
      }
    });
  }

  it('the internal timeout is still reported as timeout (msg is read only for that marker)', async () => {
    const intel: IntelligenceProvider = { evaluate: () => new Promise((r) => setTimeout(() => r('{}'), 300)) };
    const gate = new UnjustifiedStopGate({ intelligence: intel, clientTimeoutMs: 20 });
    const out = await gate.evaluate(stopInput());
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.failure.kind).toBe('timeout');
  });
});

// ── 4. IntelligenceRouter: gating and non-gating failure-swap reasons ────────────────────────

describe('IntelligenceRouter — swap degrade reasons never carry the first error text', () => {
  const NON_GATING: IntelligenceOptions = { attribution: { component: 'TopicIntentExtractor' } };
  const GATING: IntelligenceOptions = { attribution: { component: 'ExternalOperationGate', gating: true } };
  const PRIMARIES: Array<{ primary: IntelligenceFramework; target: IntelligenceFramework; tail: IntelligenceFramework[] }> = [
    { primary: 'codex-cli', target: 'pi-cli', tail: ['pi-cli', 'gemini-cli', 'claude-code'] },
    { primary: 'gemini-cli', target: 'pi-cli', tail: ['pi-cli', 'codex-cli', 'claude-code'] },
    { primary: 'pi-cli', target: 'codex-cli', tail: ['codex-cli', 'gemini-cli', 'claude-code'] },
  ];

  function build(primary: IntelligenceFramework, tail: IntelligenceFramework[], providers: Partial<Record<IntelligenceFramework, IntelligenceProvider>>, onDegrade: (i: RouterDegradeInfo) => void): IntelligenceRouter {
    const cfg: ComponentFrameworksConfig = { default: primary, failureSwap: tail };
    return new IntelligenceRouter({
      defaultProvider: { evaluate: async () => { throw new Error('claude default down'); } },
      defaultFramework: 'claude-code',
      resolveConfig: () => cfg,
      buildProvider: (fw) => providers[fw] ?? null,
      nonGatingFailureSwap: { enabled: true },
      onDegrade,
    });
  }

  for (const { primary, target, tail } of PRIMARIES) {
    for (const [name, make] of PROVIDER_ERRORS) {
      for (const [label, opts, prefix] of [['non-gating', NON_GATING, 'nongating-failure-swap:'], ['gating', GATING, 'failure-swap:']] as const) {
        it(`${primary} ${label}, ${name}: the swap reason is a fixed description`, async () => {
          const degrades: RouterDegradeInfo[] = [];
          const router = build(primary, tail, {
            [primary]: { evaluate: async () => { throw make(); } },
            [target]: { evaluate: async () => 'swapped' },
          }, (i) => degrades.push(i));
          expect(await router.evaluate(`prompt ${PROMPT_MARKER}`, opts)).toBe('swapped');
          const swap = degrades.find((d) => d.reason.startsWith(prefix));
          expect(swap).toBeDefined();
          expect(swap!.reason).toMatch(/failed \(class [a-z-]+/);
          expectNoMarkers(degrades);
        });
      }
    }
  }
});

// ── 5. LlmCircuitBreaker: OPEN log, status, trip observers ───────────────────────────────────

describe('LlmCircuitBreaker — a rate-limit trip logs and stores a fixed label, not the message', () => {
  for (const [name, make] of PROVIDER_ERRORS) {
    it(`${name}: onRateLimited keeps no message text, and the open window is unchanged`, () => {
      const logs: string[] = [];
      const trips: unknown[] = [];
      let now = 1_000_000;
      const breaker = new LlmCircuitBreaker({ openMs: 15 * 60_000, now: () => now, log: (l) => logs.push(l) });
      breaker.onTrip((e) => trips.push(e));
      const raw = `${dump(make())} — 429 rate limit; try again in 60 seconds`;
      breaker.onRateLimited(raw, 60_000);
      const status = breaker.status();
      expect(status.state).toBe('open');
      expect(status.retryAfterMs).toBe(60_000); // the parsed hint still sets the window
      expect(status.lastReason).toBe('rate-limit: provider rate-limited');
      expect(logs.join('\n')).toContain('[llm-circuit] OPEN: provider rate-limited');
      expectNoMarkers(logs);
      expectNoMarkers(status);
      expectNoMarkers(trips);
      now += 60_001;
      expect(breaker.acquire().allow).toBe(true); // half-open probe after the window, as before
    });
  }

  it('the argv-ceiling narration is still computed from the real reason', () => {
    const logs: string[] = [];
    const breaker = new LlmCircuitBreaker({ log: (l) => logs.push(l) });
    breaker.onRateLimited(`Failed to send prompt: Command failed: tmux send-keys -l ${PROMPT_MARKER} rate limit\ncommand too long`);
    expect(breaker.status().lastReason).toMatch(/^rate-limit: prompt too large for the transport/);
    expectNoMarkers(logs);
  });

  for (const [name, message] of [
    ['claude', `Claude CLI error: Command failed (exit code 1) — 429 Too Many Requests ${STDERR_MARKER}`],
    ['codex', `Codex CLI error: Command failed (exit code 1) — usage limit reached, try again in 5 minutes ${STDERR_MARKER}`],
    ['gemini', `Gemini CLI exited 1 — Quota exceeded; your quota will reset after 8s ${STDERR_MARKER}`],
  ] as const) {
    it(`${name}: through the breaker wrapper, a rate limit still trips and still throws RateLimitError (callers parse it)`, async () => {
      const logs: string[] = [];
      const breaker = new LlmCircuitBreaker({ log: (l) => logs.push(l) });
      const wrapped = new CircuitBreakingIntelligenceProvider(
        { evaluate: async () => { throw new Error(`${message} ${PROMPT_MARKER}`); } },
        breaker,
      );
      const err = await wrapped.evaluate(`prompt ${PROMPT_MARKER}`).catch((e) => e);
      expect(err).toBeInstanceOf(RateLimitError);
      expect(classifyLlmError(err)).toBe('rate-limit');
      expect(breaker.status().state).toBe('open');
      expectNoMarkers(logs);
      expectNoMarkers(breaker.status());
    });
  }
});

// ── 6. SessionManager.injectMessage failure path ─────────────────────────────────────────────

describe('SessionManager — a failed inject never sends the user message off the machine', () => {
  let project: TempProject;
  afterEach(() => project?.cleanup());

  for (const framework of ['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli', null] as const) {
    it(`framework ${framework ?? 'unknown'}: console.error and the degradation report carry no message text`, () => {
      project = createTempProject();
      const sm = new SessionManager({
        tmuxPath: echoingTmux,
        claudePath: '/usr/bin/claude',
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: [],
      }, project.state);
      const report = vi.fn();
      vi.spyOn(DegradationReporter, 'getInstance').mockReturnValue({ report } as never);
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const internals = sm as unknown as {
        getSessionFramework: (s: string) => string | null;
        performTmuxInjectionEffect: (s: string, t: string, f: string | null) => void;
        rawInject: (s: string, t: string) => boolean;
      };
      internals.getSessionFramework = () => framework;
      internals.performTmuxInjectionEffect = (_s, text) => {
        // Exactly what execFileSync throws when `tmux send-keys -l -- <text>` fails.
        throw Object.assign(new Error(`Command failed: tmux send-keys -t =echo-topic: -l -- ${text}\n${STDERR_MARKER}`), {
          status: 1, signal: null, cmd: `tmux send-keys -l -- ${text} ${CMD_MARKER}`,
          stderr: `${STDERR_MARKER} ${text}`, stdout: STDOUT_MARKER, cause: new Error(CAUSE_MARKER),
        });
      };
      const delivered = internals.rawInject('echo-topic', `hello from the user ${PROMPT_MARKER} ${PATH_MARKER}`);
      expect(delivered).toBe(false);
      expect(report).toHaveBeenCalledTimes(1);
      expect(report.mock.calls[0]![0]).toMatchObject({
        feature: 'SessionManager.injectMessage',
        reason: 'Failed to inject message: tmux error (exit code 1)',
      });
      expectNoMarkers(report.mock.calls);
      expectNoMarkers(consoleError.mock.calls);
    });
  }
});

// ── 7. Codex CLI provider, plain mode: the thrown error ──────────────────────────────────────

describe('CodexCliIntelligenceProvider plain mode — the thrown error drops the echoed command line', () => {
  let prevProbeScale: string | undefined;
  beforeAll(() => {
    prevProbeScale = process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
    process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = '10';
  });
  afterAll(() => {
    if (prevProbeScale === undefined) delete process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
    else process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = prevProbeScale;
  });

  it('prompt (a positional argv element) is not in the error; stderr stays for the rate-limit reader', async () => {
    const codex = path.join(binDir, 'codex-fail');
    fs.writeFileSync(codex, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "codex-cli 0.50.0"; exit 0; fi\necho "bad arg from codex" >&2\nexit 3\n', { mode: 0o755 });
    const workDir = path.join(binDir, 'codex-work');
    fs.mkdirSync(workDir, { recursive: true });
    const provider = new CodexCliIntelligenceProvider({ codexPath: codex, workingDirectory: workDir, resolveExecJson: () => false });
    const err = await provider.evaluate(`prompt ${PROMPT_MARKER} ${PATH_MARKER}`).catch((e) => e);
    // stderr stays in the thrown error: the breaker's rate-limit reader needs it (its sinks are
    // covered above). Only the echoed command line, which holds the prompt, is gone.
    expect((err as Error).message).toMatch(/^Codex CLI error: Command failed \(exit code 3\) — bad arg from codex/);
    expect(classifyLlmError(err)).toBe('cli-exit');
    expectNoMarkers(err);
  });
});

// ── 8. The helper itself ─────────────────────────────────────────────────────────────────────

describe('safeErrorDetail', () => {
  it('keeps only structured values from an exec failure and its cause chain', () => {
    const err = execFailure('codex', { code: 2, signal: 'SIGTERM', killed: true });
    const d = safeErrorDetail(err);
    expect(d).toEqual({ errorClass: 'timeout', exitCode: 2, signal: 'SIGTERM', errno: null, timedOut: true });
    expect(describeFailureSafely(err)).toBe('class timeout, exit code 2, signal SIGTERM, timed out');
    expectNoMarkers(d);
  });

  it('a multi-line prompt in the echoed command cannot steer the class', () => {
    const err = Object.assign(new Error(`Command failed: claude -p line one\n429 rate limit quota ${PROMPT_MARKER}\n`), { code: 1, stderr: '' });
    expect(safeErrorDetail(err).errorClass).toBe('cli-exit');
  });

  it('rejects free text smuggled through structured fields', () => {
    const err = { code: `ENOENT ${PROMPT_MARKER}`, signal: `SIGTERM ${PROMPT_MARKER}`, status: 'x', message: PROMPT_MARKER };
    expectNoMarkers(safeErrorDetail(err));
    expectNoMarkers(describeFailureSafely(err));
  });

  it('never throws on a hostile error object', () => {
    const hostile = new Proxy({}, { get() { throw new Error(PROMPT_MARKER); } });
    expect(() => describeFailureSafely(hostile)).not.toThrow();
    expectNoMarkers(describeFailureSafely(hostile));
    expect(classifyTmuxFailure(hostile)).toBe('tmux-error');
  });

  it('execFailureWithoutCommand keeps exit values and passes non-exec messages through', () => {
    expect(execFailureWithoutCommand(execFailure('codex', { code: 3 }))).toBe('Command failed (exit code 3)');
    expect(execFailureWithoutCommand(new Error('spawn codex ENOENT'))).toBe('spawn codex ENOENT');
  });
});
