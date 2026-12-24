// safe-git-allow: test file — direct fs usage is fixture setup only.
/**
 * CodexCliIntelligenceProvider exec-json mode (token-audit-completeness,
 * Slice 1): both-modes hygiene args, stdin prompt, file-only result
 * semantics, kill-switch resolution, both-levers error text, and the
 * END-TO-END funnel error row carrying post-SIGTERM tokens.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  CodexCliIntelligenceProvider,
  createCodexExecJsonConfigResolver,
  _resetUsageDriftEmissionForTest,
} from '../../src/core/CodexCliIntelligenceProvider.js';
import {
  CircuitBreakingIntelligenceProvider,
  setFeatureMetricsRecorder,
} from '../../src/core/CircuitBreakingIntelligenceProvider.js';
import { LlmCircuitBreaker } from '../../src/core/LlmCircuitBreaker.js';
import { CODEX_CHATGPT_FALLBACK_MODEL } from '../../src/providers/adapters/openai-codex/models.js';

let fixtureDir: string;
let prevEnv: string | undefined;

function argvFile(): string {
  return path.join(fixtureDir, 'argv.txt');
}
function stdinFile(): string {
  return path.join(fixtureDir, 'stdin.txt');
}
function readArgv(): string[] {
  return fs.readFileSync(argvFile(), 'utf-8').split('\n').filter(Boolean);
}

/**
 * Fake codex: records argv + stdin; in json mode (--output-last-message
 * present) emits a token_count event on stdout and writes the result FILE;
 * in plain mode prints the result to stdout.
 */
function writeFakeCodex(opts: { resultText?: string; writeFile?: boolean } = {}): string {
  const resultText = opts.resultText ?? 'RESULT';
  const writeFile = opts.writeFile !== false;
  const p = path.join(fixtureDir, 'fake-codex.sh');
  fs.writeFileSync(
    p,
    `#!/bin/sh
ARGS_OUT="${argvFile()}"
: > "$ARGS_OUT"
OUTFILE=""
PREV=""
for a in "$@"; do
  printf '%s\\n' "$a" >> "$ARGS_OUT"
  if [ "$PREV" = "--output-last-message" ]; then OUTFILE="$a"; fi
  PREV="$a"
done
cat > "${stdinFile()}"
if [ -n "$OUTFILE" ]; then
  echo '{"type":"thread.started","thread_id":"thread-1"}'
  echo '{"msg":{"type":"token_count","info":{"total_token_usage":{"input_tokens":42,"cached_input_tokens":12,"output_tokens":7,"total_tokens":49}}}}'
  ${writeFile ? `printf '%s' '${resultText}' > "$OUTFILE"` : ': # deliberately no result file'}
else
  printf '%s' '${resultText}'
fi
exit 0
`,
    { mode: 0o755 },
  );
  return p;
}

beforeEach(() => {
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-provider-fixture-'));
  prevEnv = process.env.INSTAR_CODEX_EXEC_JSON;
  delete process.env.INSTAR_CODEX_EXEC_JSON;
  _resetUsageDriftEmissionForTest();
});

afterEach(() => {
  if (prevEnv === undefined) delete process.env.INSTAR_CODEX_EXEC_JSON;
  else process.env.INSTAR_CODEX_EXEC_JSON = prevEnv;
  setFeatureMetricsRecorder(null);
  try {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
});

describe('exec-json mode (default)', () => {
  it('self-heals a retired model through the real exec-json spawn path', async () => {
    const calls = path.join(fixtureDir, 'fallback-calls.txt');
    const script = path.join(fixtureDir, 'retired-model.sh');
    fs.writeFileSync(script, `#!/bin/sh
OUTFILE=""
MODEL=""
PREV=""
for a in "$@"; do
  if [ "$PREV" = "--output-last-message" ]; then OUTFILE="$a"; fi
  if [ "$PREV" = "--model" ]; then MODEL="$a"; fi
  PREV="$a"
done
cat > /dev/null
echo "$MODEL" >> "${calls}"
if [ "$MODEL" != "${CODEX_CHATGPT_FALLBACK_MODEL}" ]; then
  echo "Error 400: The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account." >&2
  exit 1
fi
printf '%s' 'RECOVERED-JSON' > "$OUTFILE"
exit 0
`, { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({ codexPath: script });

    await expect(provider.evaluate('p', { model: 'gpt-5.5' })).resolves.toBe('RECOVERED-JSON');
    // Asserted against the CONSTANT, not a literal: the floor moves every time
    // OpenAI retires a model (three times so far), and a hardcoded name here
    // silently re-breaks this mechanism test on each move.
    expect(fs.readFileSync(calls, 'utf-8').trim().split('\n')).toEqual([
      'gpt-5.5',
      CODEX_CHATGPT_FALLBACK_MODEL,
    ]);
  });

  it('noLocalTools disables the local tools for that call only (docs/specs/ecosystem-idea-pipeline.md §1)', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: writeFakeCodex() });
    await provider.evaluate('plain call', { attribution: { component: 'test' } });
    expect(readArgv()).not.toContain('--disable');
    await provider.evaluate('outside text', { noLocalTools: true, attribution: { component: 'test' } });
    const argv = readArgv();
    expect(argv[argv.indexOf('--disable') + 1]).toBe('shell_tool');
    expect(argv).toContain('unified_exec');
    expect(argv).toContain('mcp_servers={}');
    expect(argv).toContain('read-only');
  });

  it('passes --json + absolute --output-last-message, keeps ALL hygiene args, moves the prompt to stdin', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: writeFakeCodex() });
    const usages: Array<{ inputTokens: number; outputTokens: number; cachedTokens?: number }> = [];
    const result = await provider.evaluate('the json prompt', {
      onUsage: (u) => usages.push(u),
    });

    expect(result).toBe('RESULT');
    const argv = readArgv();
    expect(argv[0]).toBe('exec');
    expect(argv).toContain('--json');
    const outIdx = argv.indexOf('--output-last-message');
    expect(outIdx).toBeGreaterThan(-1);
    expect(path.isAbsolute(argv[outIdx + 1])).toBe(true);
    // Hygiene set preserved (clean-call spec) in json mode:
    expect(argv).toContain('--sandbox');
    expect(argv).toContain('read-only');
    expect(argv).toContain('--cd');
    expect(argv).toContain('-c');
    expect(argv).toContain('project_doc_max_bytes=0');
    expect(argv).toContain('--skip-git-repo-check');
    // The prompt is OFF argv — positional is '-', prompt arrives via stdin.
    expect(argv[argv.length - 1]).toBe('-');
    expect(argv).not.toContain('the json prompt');
    expect(fs.readFileSync(stdinFile(), 'utf-8')).toBe('the json prompt');
    // Per-call usage parsed from the event stream, cachedTokens included.
    // The unified usage ledger's `detail` is additive; the folded fields are unchanged.
    expect(usages.map(({ detail: _d, ...u }) => u)).toEqual([{ inputTokens: 42, outputTokens: 7, cachedTokens: 12 }]);
  });

  it('a call on a pool account is not saved as a session, and names none to the usage ledger', async () => {
    const seen: Array<string | null | undefined> = [];
    const onUsage = (u: { detail?: { sessionId?: string | null } }) => { seen.push(u.detail?.sessionId); };
    const pooled = new CodexCliIntelligenceProvider({
      codexPath: writeFakeCodex(),
      resolveAccount: () => ({ accountId: 'codex-b', configHome: fixtureDir }),
    });
    await expect(pooled.evaluate('pooled', { onUsage })).resolves.toBe('RESULT');
    expect(readArgv()).toContain('--ephemeral');

    // Ambient login: stays saved, because an agent without a pool reads its limits from there.
    await new CodexCliIntelligenceProvider({ codexPath: writeFakeCodex() }).evaluate('ambient', { onUsage });
    expect(readArgv()).not.toContain('--ephemeral');
    expect(seen).toEqual([null, 'thread-1']);
  });

  it('result comes from the FILE only — never stdout events', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: writeFakeCodex({ resultText: 'file-authority' }),
    });
    await expect(provider.evaluate('p')).resolves.toBe('file-authority');
  });

  it('empty-after-trim file with exit 0 resolves "" (mode-equivalent with plain)', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: writeFakeCodex({ resultText: '  \n ' }),
    });
    await expect(provider.evaluate('p')).resolves.toBe('');
  });

  it('missing result file after exit 0 rejects loudly (masking would hide argument rot)', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: writeFakeCodex({ writeFile: false }),
    });
    await expect(provider.evaluate('p')).rejects.toThrow(/output-last-message file missing/);
  });

  it('rejects an oversized result file instead of an unbounded read', async () => {
    const script = path.join(fixtureDir, 'oversize.sh');
    fs.writeFileSync(
      script,
      `#!/bin/sh
OUTFILE=""
PREV=""
for a in "$@"; do
  if [ "$PREV" = "--output-last-message" ]; then OUTFILE="$a"; fi
  PREV="$a"
done
cat > /dev/null
head -c 17000000 /dev/zero > "$OUTFILE"
exit 0
`,
      { mode: 0o755 },
    );
    const provider = new CodexCliIntelligenceProvider({ codexPath: script });
    await expect(provider.evaluate('p')).rejects.toThrow(/refusing unbounded read/);
  }, 15000);

  it('unknown-flag fast-exit (old CLI) rejects naming BOTH recovery levers — while a ≥1MB prompt write is in flight, without crashing', async () => {
    const script = path.join(fixtureDir, 'oldcli.sh');
    fs.writeFileSync(
      script,
      `#!/bin/sh\necho "error: unexpected argument '--json' found" >&2\nexit 2\n`,
      { mode: 0o755 },
    );
    const provider = new CodexCliIntelligenceProvider({ codexPath: script });
    const bigPrompt = 'P'.repeat(1024 * 1024 + 16);
    await expect(provider.evaluate(bigPrompt)).rejects.toThrow(
      /intelligence\.codexExecJson.*INSTAR_CODEX_EXEC_JSON=0|INSTAR_CODEX_EXEC_JSON=0.*intelligence\.codexExecJson/s,
    );
  });

  // Live 2026-10-14: eight feedback-readiness calls failed as "Codex CLI error (exec --json,
  // exit 1)" and nothing else — in --json mode codex reports the cause on STDOUT (an `error`
  // event or `turn.failed`), and stderr is empty. The cause was only recoverable four days
  // later from the rollout files. The thrown Error now carries the LAST such message, bounded.
  it('carries the last error/turn.failed message from the event stream into the thrown Error, bounded', async () => {
    const script = path.join(fixtureDir, 'ratelimited.sh');
    const filler = 'x'.repeat(1_000);
    fs.writeFileSync(
      script,
      `#!/bin/sh
cat > /dev/null
echo '{"type":"error","message":"Codex is ignoring 2 unrecognized configuration settings. Check for typos or deprecated settings."}'
echo '{"type":"turn.started"}'
echo '{"type":"turn.failed","error":{"message":"exceeded retry limit, last status: 429 Too Many Requests ${filler}"}}'
exit 1
`,
      { mode: 0o755 },
    );
    const provider = new CodexCliIntelligenceProvider({ codexPath: script });
    const err = await provider.evaluate('p').then(() => null, (e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err!.message).toMatch(/^Codex CLI error \(exec --json, exit 1\) — last event: exceeded retry limit, last status: 429 Too Many Requests/);
    expect(err!.message).not.toContain('unrecognized configuration'); // the LAST event, not the first warning
    expect(err!.message.length).toBeLessThan(400); // bounded: the 1000-char tail is cut
  });

  it('cleans up the per-call out-dir on success', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: writeFakeCodex() });
    await provider.evaluate('p');
    // The fake CLI records the exact output file this call received. Assert
    // cleanup of that directory; concurrent processes also use os.tmpdir().
    const argv = readArgv();
    const outputFlag = argv.indexOf('--output-last-message');
    expect(outputFlag).toBeGreaterThanOrEqual(0);
    const outputFile = argv[outputFlag + 1];
    expect(outputFile).toBeTruthy();
    expect(path.basename(path.dirname(outputFile!))).toMatch(/^instar-codex-out-/);
    expect(fs.existsSync(path.dirname(outputFile!))).toBe(false);
  });
});

describe('kill-switch (plain mode)', () => {
  it('env INSTAR_CODEX_EXEC_JSON=0 restores the plain invocation byte-for-byte', async () => {
    process.env.INSTAR_CODEX_EXEC_JSON = '0';
    const provider = new CodexCliIntelligenceProvider({ codexPath: writeFakeCodex({ resultText: 'plain-out' }) });
    const result = await provider.evaluate('the plain prompt');
    expect(result).toBe('plain-out');
    const argv = readArgv();
    expect(argv[0]).toBe('exec');
    expect(argv).not.toContain('--json');
    expect(argv).not.toContain('--output-last-message');
    expect(argv[argv.length - 1]).toBe('the plain prompt'); // positional prompt
    // Hygiene set identical in plain mode:
    expect(argv).toContain('--cd');
    expect(argv).toContain('project_doc_max_bytes=0');
    expect(argv).toContain('--skip-git-repo-check');
  });

  it('a resolveExecJson closure returning false selects plain mode per call', async () => {
    let on = false;
    const provider = new CodexCliIntelligenceProvider({
      codexPath: writeFakeCodex({ resultText: 'either' }),
      resolveExecJson: () => on,
    });
    await provider.evaluate('p1');
    expect(readArgv()).not.toContain('--json');
    on = true; // per-call read survives provider caching
    await provider.evaluate('p2');
    expect(readArgv()).toContain('--json');
  });
});

describe('createCodexExecJsonConfigResolver', () => {
  it('config key wins when present; flip applies after the TTL', async () => {
    const cfg = path.join(fixtureDir, 'config.json');
    fs.writeFileSync(cfg, JSON.stringify({ intelligence: { codexExecJson: false } }));
    const resolve = createCodexExecJsonConfigResolver(cfg, 1);
    expect(resolve()).toBe(false);
    fs.writeFileSync(cfg, JSON.stringify({ intelligence: { codexExecJson: true } }));
    await new Promise((r) => setTimeout(r, 5));
    expect(resolve()).toBe(true);
  });

  it('corrupt config + env=0 → plain mode (the env lever stays honest)', () => {
    const cfg = path.join(fixtureDir, 'config.json');
    fs.writeFileSync(cfg, '{ this is not json');
    process.env.INSTAR_CODEX_EXEC_JSON = '0';
    expect(createCodexExecJsonConfigResolver(cfg, 1)()).toBe(false);
  });

  it('corrupt config without the env lever → default ON', () => {
    const cfg = path.join(fixtureDir, 'config.json');
    fs.writeFileSync(cfg, '{ nope');
    expect(createCodexExecJsonConfigResolver(cfg, 1)()).toBe(true);
  });

  it('missing config file falls through to the env default', () => {
    const resolve = createCodexExecJsonConfigResolver(path.join(fixtureDir, 'absent.json'), 1);
    expect(resolve()).toBe(true);
    process.env.INSTAR_CODEX_EXEC_JSON = '0';
    expect(createCodexExecJsonConfigResolver(path.join(fixtureDir, 'absent.json'), 1)()).toBe(false);
  });

  it('config present but key absent → env default applies', () => {
    const cfg = path.join(fixtureDir, 'config.json');
    fs.writeFileSync(cfg, JSON.stringify({ intelligence: {} }));
    expect(createCodexExecJsonConfigResolver(cfg, 1)()).toBe(true);
  });
});

describe('end-to-end: funnel error row carries post-SIGTERM tokens', () => {
  it('timeout-mid-stream records an error row WITH the final flushed usage', async () => {
    const script = path.join(fixtureDir, 'trap.sh');
    fs.writeFileSync(
      script,
      `#!/bin/sh
# A real codex answers --version at once (the older-CLI model check reads it).
if [ "$1" = "--version" ]; then echo "codex-cli 0.169.0"; exit 0; fi
trap 'printf %s\\\\n "{\\"msg\\":{\\"type\\":\\"token_count\\",\\"info\\":{\\"total_token_usage\\":{\\"input_tokens\\":777,\\"cached_input_tokens\\":300,\\"output_tokens\\":111,\\"total_tokens\\":888}}}}"; exit 1' TERM
cat > /dev/null
printf %s\\\\n '{"msg":{"type":"token_count","info":{"total_token_usage":{"input_tokens":5,"output_tokens":1,"total_tokens":6}}}}'
i=0; while [ $i -lt 100 ]; do sleep 0.1; i=$((i+1)); done
`,
      { mode: 0o755 },
    );
    const captured: Array<Record<string, unknown>> = [];
    setFeatureMetricsRecorder({ record: (e) => captured.push(e as Record<string, unknown>) });

    const provider = new CircuitBreakingIntelligenceProvider(
      new CodexCliIntelligenceProvider({ codexPath: script }),
      new LlmCircuitBreaker(),
    );

    await expect(
      provider.evaluate('p', {
        timeoutMs: 500,
        attribution: { component: 'CanaryTimeoutFeature' },
      }),
    ).rejects.toThrow(/timed out/);

    const errorRow = captured.find((r) => r.outcome === 'error');
    expect(errorRow).toBeDefined();
    expect(errorRow!.feature).toBe('CanaryTimeoutFeature');
    // The END-TO-END assertion: the final post-SIGTERM token_count flush
    // reached the ledger row, not just the provider callback.
    expect(errorRow!.tokensIn).toBe(777);
    expect(errorRow!.tokensOut).toBe(111);
    expect(errorRow!.tokensCached).toBe(300);
    expect(errorRow!.framework).toBe('codex-cli');
  }, 20000);
});

// ── codex 0.144 shutdown-linger regression (2026-07-09) ─────────────────────
//
// codex 0.144 `exec --json` emits agent_message + turn.completed, then LINGERS
// ~16-30s before writing --output-last-message and exiting. Instar's 30s
// timeout used to kill the ALREADY-COMPLETED process → the call was recorded as
// an error (many WITH usage, since turn.completed had been parsed). The fix
// settles on the terminal turn using the structured agent_message event as the
// result, reaping the lingering child. This is the ~92% internal-call failure.
describe('codex 0.144 shutdown-linger — early terminal settle', () => {
  /**
   * Fake codex 0.144: emits the agent_message + turn.completed events, then
   * LINGERS (sleep) WITHOUT writing --output-last-message — proving the result
   * is sourced from the structured event, not the (not-yet-written) file. The
   * lingering sleep far exceeds the provider's timeout; the fix must settle
   * long before it.
   */
  function writeLingerFakeCodex(resultText = 'EVENT-RESULT'): string {
    const p = path.join(fixtureDir, 'linger-codex.sh');
    fs.writeFileSync(
      p,
      `#!/bin/sh
# A real codex answers --version at once (the older-CLI model check reads it).
if [ "$1" = "--version" ]; then echo "codex-cli 0.169.0"; exit 0; fi
cat > /dev/null
printf '%s\\n' '{"type":"item.completed","item":{"type":"agent_message","text":"${resultText}"}}'
printf '%s\\n' '{"type":"turn.completed","usage":{"input_tokens":120,"cached_input_tokens":90,"output_tokens":8,"total_tokens":128}}'
# shutdown-linger: NEVER write the --output-last-message file; sleep past the timeout.
sleep 30
exit 0
`,
      { mode: 0o755 },
    );
    return p;
  }

  it('settles from the agent_message event (not the deferred file) and returns the result fast', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: writeLingerFakeCodex('LINGER-OK') });
    const usages: Array<{ inputTokens: number; outputTokens: number; cachedTokens?: number }> = [];
    const started = Date.now();
    // timeoutMs 30s (the real default). WITHOUT the fix this would linger past
    // it and reject as a timeout; WITH the fix it settles in well under a second.
    const result = await provider.evaluate('p', {
      timeoutMs: 30000,
      onUsage: (u) => usages.push(u),
    });
    const elapsed = Date.now() - started;
    expect(result).toBe('LINGER-OK');
    // Far below the fake's 30s shutdown linger (the regression signal) and the
    // 15s test limit, with room for a loaded runner: 3s flaked at 3131ms on #4063.
    expect(elapsed).toBeLessThan(8000); // did NOT wait out the 30s linger
    // Usage from turn.completed was parsed and reported (success carries usage).
    // The unified usage ledger's `detail` is additive; the folded fields are unchanged.
    expect(usages.map(({ detail: _d, ...u }) => u)).toEqual([{ inputTokens: 120, outputTokens: 8, cachedTokens: 90 }]);
  }, 15000);

  it('records a SUCCESS (unclassified) row WITH usage through the funnel — not an error', async () => {
    const captured: Array<Record<string, unknown>> = [];
    setFeatureMetricsRecorder({ record: (e) => captured.push(e as Record<string, unknown>) });
    const provider = new CircuitBreakingIntelligenceProvider(
      new CodexCliIntelligenceProvider({ codexPath: writeLingerFakeCodex('OK') }),
      new LlmCircuitBreaker(),
    );
    const result = await provider.evaluate('p', {
      timeoutMs: 30000,
      attribution: { component: 'TopicIntentExtractor' },
    });
    expect(result).toBe('OK');
    expect(captured.find((r) => r.outcome === 'error')).toBeUndefined();
    const okRow = captured.find((r) => r.outcome === 'unclassified');
    expect(okRow).toBeDefined();
    expect(okRow!.feature).toBe('TopicIntentExtractor');
    expect(okRow!.framework).toBe('codex-cli');
    expect(okRow!.tokensIn).toBe(120);
  }, 15000);

  it('a turn.failed stream is STILL a failure (the fix cannot mask real failures)', async () => {
    // Emits turn.failed (NOT turn.completed) then exits non-zero: no terminal
    // completion → no early settle → the existing error path throws.
    const script = path.join(fixtureDir, 'failed-codex.sh');
    fs.writeFileSync(
      script,
      `#!/bin/sh
cat > /dev/null
printf '%s\\n' '{"type":"turn.failed","error":{"message":"model refused"}}'
exit 1
`,
      { mode: 0o755 },
    );
    const provider = new CodexCliIntelligenceProvider({ codexPath: script });
    await expect(provider.evaluate('p', { timeoutMs: 5000 })).rejects.toThrow(/Codex CLI error/);
  }, 10000);

  it('turn.completed WITHOUT an agent_message does NOT early-settle (falls through to the file path)', async () => {
    // No agent_message ⇒ settleOnTerminalLine never fires ⇒ the call waits for
    // exit and reads the file as authority (unchanged behavior). Here the
    // process exits promptly and writes the file.
    const script = path.join(fixtureDir, 'nomsg-codex.sh');
    fs.writeFileSync(
      script,
      `#!/bin/sh
OUTFILE=""
PREV=""
for a in "$@"; do
  if [ "$PREV" = "--output-last-message" ]; then OUTFILE="$a"; fi
  PREV="$a"
done
cat > /dev/null
printf '%s\\n' '{"type":"turn.completed","usage":{"input_tokens":3,"output_tokens":1,"total_tokens":4}}'
printf '%s' 'FILE-AUTHORITY' > "$OUTFILE"
exit 0
`,
      { mode: 0o755 },
    );
    const provider = new CodexCliIntelligenceProvider({ codexPath: script });
    await expect(provider.evaluate('p', { timeoutMs: 5000 })).resolves.toBe('FILE-AUTHORITY');
  }, 10000);
});
