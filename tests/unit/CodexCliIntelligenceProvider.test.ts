/**
 * Unit tests — CodexCliIntelligenceProvider.
 *
 * The provider spawns the codex binary with a specific arg shape:
 * model, sandbox mode, --cd, --skip-git-repo-check, then the prompt.
 * We use a tiny shell-script "fake codex" that echoes its argv so we
 * can assert the exact argument list without depending on an installed
 * codex binary.
 *
 * Regression-critical: the `--skip-git-repo-check` flag must be passed.
 * Without it, codex refuses to run when --cd points at any non-git
 * directory, which breaks every Codex-based agent whose state dir
 * isn't a git checkout.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CodexCliIntelligenceProvider } from '../../src/core/CodexCliIntelligenceProvider.js';
import { CODEX_CHATGPT_FALLBACK_MODEL } from '../../src/providers/adapters/openai-codex/models.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const FAKE_CODEX_SCRIPT = `#!/bin/sh
# Echo every argv as one line each, prefixed so we can parse it back.
for a in "$@"; do
  echo "ARG:$a"
done
echo "DONE"
exit 0
`;

let tmpDir: string;
let fakeCodexPath: string;
let nonGitDir: string;
let prevExecJson: string | undefined;
let prevProbeScale: string | undefined;

beforeAll(() => {
  // This file pins the PLAIN-mode (kill-switch) invocation contract — the
  // fake codex echoes argv to stdout, which is only the result channel in
  // plain mode. The default exec-json path's contracts (args, stdin prompt,
  // file-only result, usage parse) are pinned by
  // tests/unit/codex-cli-provider-execjson.test.ts.
  prevExecJson = process.env.INSTAR_CODEX_EXEC_JSON;
  process.env.INSTAR_CODEX_EXEC_JSON = '0';
  // The fake CLIs here are shell scripts. On a busy machine one can take longer
  // than the product's 2 s `--version` deadline to start, which reads as an
  // unreadable version and keeps the newer model. Give the probe 20 s in this file.
  prevProbeScale = process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
  process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = '10';
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-provider-test-'));
  fakeCodexPath = path.join(tmpDir, 'fake-codex');
  fs.writeFileSync(fakeCodexPath, FAKE_CODEX_SCRIPT, { mode: 0o755 });
  nonGitDir = path.join(tmpDir, 'not-a-git-repo');
  fs.mkdirSync(nonGitDir, { recursive: true });
});

afterAll(() => {
  if (prevExecJson === undefined) delete process.env.INSTAR_CODEX_EXEC_JSON;
  else process.env.INSTAR_CODEX_EXEC_JSON = prevExecJson;
  if (prevProbeScale === undefined) delete process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
  else process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = prevProbeScale;
  SafeFsExecutor.safeRmSync(tmpDir, {
    recursive: true,
    force: true,
    operation: 'tests/unit/CodexCliIntelligenceProvider.test.ts:afterAll',
  });
});

function parseArgs(output: string): string[] {
  return output
    .split('\n')
    .filter(line => line.startsWith('ARG:'))
    .map(line => line.slice(4));
}

describe('CodexCliIntelligenceProvider — spawn args', () => {
  it('always passes --skip-git-repo-check so non-git state dirs work', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: fakeCodexPath,
      workingDirectory: nonGitDir,
    });

    const stdout = await provider.evaluate('classify: refactor python helper');
    const args = parseArgs(stdout);

    expect(args).toContain('--skip-git-repo-check');
  });

  it('passes exec, --model, --sandbox, --cd, --skip-git-repo-check, then prompt as positional', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: fakeCodexPath,
      workingDirectory: nonGitDir,
      sandboxMode: 'read-only',
    });

    const stdout = await provider.evaluate('classify: hello', { model: 'fast' });
    const args = parseArgs(stdout);

    expect(args[0]).toBe('exec');
    expect(args).toContain('--model');
    expect(args).toContain('--sandbox');
    expect(args).toContain('read-only');
    expect(args).toContain('--cd');
    expect(args).toContain('--skip-git-repo-check');
    // Prompt is the last positional.
    expect(args[args.length - 1]).toBe('classify: hello');
  });

  it('honors a custom sandbox mode', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: fakeCodexPath,
      workingDirectory: nonGitDir,
      sandboxMode: 'workspace-write',
    });

    const stdout = await provider.evaluate('do thing');
    const args = parseArgs(stdout);
    const sandboxIdx = args.indexOf('--sandbox');
    expect(sandboxIdx).toBeGreaterThanOrEqual(0);
    expect(args[sandboxIdx + 1]).toBe('workspace-write');
  });

  it('returns stdout trimmed of trailing whitespace', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: fakeCodexPath,
      workingDirectory: nonGitDir,
    });

    const stdout = await provider.evaluate('hi');
    // Our fake codex emits "ARG:exec\n…\nDONE\n" — final trim drops the trailing newline.
    expect(stdout.endsWith('\n')).toBe(false);
    expect(stdout.endsWith('DONE')).toBe(true);
  });

  it('rejects with a wrapped error when the codex binary exits non-zero', async () => {
    const failingScript = path.join(tmpDir, 'fail-codex');
    fs.writeFileSync(failingScript, '#!/bin/sh\necho "bad arg" >&2\nexit 2\n', { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({
      codexPath: failingScript,
      workingDirectory: nonGitDir,
    });

    await expect(provider.evaluate('hi')).rejects.toThrow(/Codex CLI error/);
  });
});

describe('CodexCliIntelligenceProvider — per-call timeout (IntelligenceOptions.timeoutMs)', () => {
  // Regression for the two-walls conformance-gate timeout bug
  // (docs/specs/conformance-gate-timeout.md): the provider used to hardcode the
  // execFile timeout at 30s and ignore the caller's budget. `timeout` is an
  // execFile option, not argv, so we assert it behaviorally with a slow fake.
  let slowCodexPath: string;

  beforeAll(() => {
    slowCodexPath = path.join(tmpDir, 'slow-codex');
    fs.writeFileSync(slowCodexPath, '#!/bin/sh\nsleep 1\necho "DONE"\nexit 0\n', { mode: 0o755 });
  });

  it('honors a short timeoutMs — kills a slow call (pre-fix this budget was ignored)', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: slowCodexPath, workingDirectory: nonGitDir });
    await expect(provider.evaluate('hi', { timeoutMs: 100 })).rejects.toThrow();
  });

  it('a generous timeoutMs lets the same slow call finish', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: slowCodexPath, workingDirectory: nonGitDir });
    await expect(provider.evaluate('hi', { timeoutMs: 5000 })).resolves.toContain('DONE');
  });

  it('without timeoutMs the 30s default is unchanged — a sub-default call still resolves', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: slowCodexPath, workingDirectory: nonGitDir });
    await expect(provider.evaluate('hi')).resolves.toContain('DONE');
  });
});

describe('CodexCliIntelligenceProvider — fenced triage launch', () => {
  it('reaps a plain-mode child that ignores SIGTERM before releasing the call', async () => {
    const pidFile = path.join(tmpDir, 'fenced-triage-stubborn-pid');
    const binary = path.join(tmpDir, 'fenced-triage-stubborn-codex');
    fs.writeFileSync(binary, `#!/usr/bin/env node\nconst fs = require('node:fs');\nprocess.on('SIGTERM', () => {});\nfs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetInterval(() => {}, 1000);\n`, { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({ codexPath: binary, workingDirectory: nonGitDir,
      resolveExecJson: () => false });
    const controller = new AbortController();
    const call = provider.evaluate('triage', { model: 'gpt-6-astra', strictModelPin: true,
      requiredRoute: { framework: 'codex-cli', modelId: 'gpt-6-astra' },
      accountOverride: { accountId: 'pool-1', configHome: tmpDir }, signal: controller.signal });
    // Wait for the pid itself, not for the file: writeFileSync creates the file before it writes, so a
    // reader on a busy machine can see it empty. Number('') is 0, and process.kill(0, 0) signals this
    // test's own process group and never throws, which made the last assertion fail by chance.
    const readPid = (): number => {
      try { return Number(fs.readFileSync(pidFile, 'utf8')); } catch { return 0; }
    };
    for (let n = 0; n < 300 && !(readPid() > 0); n++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const pid = readPid();
    expect(pid).toBeGreaterThan(0);
    controller.abort();
    await expect(call).rejects.toThrow('aborted');
    expect(() => process.kill(pid, 0)).toThrow();
  }, 8_000);

  it('pins file-backed credentials for the same auth.json used by quota admission', async () => {
    const argsFile = path.join(tmpDir, 'fenced-triage-args');
    const binary = path.join(tmpDir, 'fenced-triage-args-codex');
    fs.writeFileSync(binary, `#!/bin/sh\nprintf '%s\\n' "$@" > "${argsFile}"\necho DONE\n`, { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({ codexPath: binary, workingDirectory: nonGitDir,
      resolveExecJson: () => false });
    const requiredRoute = { framework: 'codex-cli' as const, modelId: 'gpt-6-astra' };
    await expect(provider.evaluate('triage', { model: 'gpt-6-astra', strictModelPin: true, requiredRoute,
      accountOverride: { accountId: 'pool-1', configHome: tmpDir } })).resolves.toBe('DONE');
    expect(fs.readFileSync(argsFile, 'utf8')).toContain('cli_auth_credentials_store="file"');
  });

  it.each([
    ['codex-cli 0.165.0', 'balanced', 'gpt-6-sol'],
    ['codex-cli 0.165.0', 'capable', 'gpt-6-astra'],
    ['codex-cli 0.169.0', 'balanced', 'gpt-6.2-sol'],
    ['codex-cli 0.169.0', 'capable', 'gpt-6.2-astra'], // below gpt-6.3-astra's 0.177.1 floor
    ['codex-cli 0.172.0', 'capable', 'gpt-6.2-astra'],
    ['codex-cli 0.177.1', 'capable', 'gpt-6.3-astra'],
    ['codex-cli 0.177.3', 'capable', 'gpt-6.3-astra'],
    ['codex-cli 0.177.3', 'balanced', 'gpt-6.2-sol'],
    ['not a version', 'capable', 'gpt-6.3-astra'], // unreadable: keep; the refusal self-heal covers it
    ['codex-cli 0.165.0', 'fast', 'gpt-6-luna'],
  ])('CLI "%s", tier %s launches --model %s', async (versionLine, tier, expected) => {
    const argsFile = path.join(tmpDir, `older-cli-args-${tier}-${versionLine.replace(/\W/g, '')}`);
    const binary = path.join(tmpDir, `older-cli-codex-${tier}-${versionLine.replace(/\W/g, '')}`);
    fs.writeFileSync(binary, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "${versionLine}"; exit 0; fi\nprintf '%s\\n' "$@" > "${argsFile}"\necho DONE\n`, { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({ codexPath: binary, workingDirectory: nonGitDir, resolveExecJson: () => false });
    let reported: string | undefined;
    await expect(provider.evaluate('hello', { model: tier as 'balanced', onModel: (m) => { reported = m.model; } })).resolves.toBe('DONE');
    const args = fs.readFileSync(argsFile, 'utf8').split('\n');
    expect(args[args.indexOf('--model') + 1]).toBe(expected);
    expect(reported).toBe(expected);
  });

  it('never swaps a strict pin, even on an older CLI', async () => {
    const argsFile = path.join(tmpDir, 'older-cli-strict-args');
    const binary = path.join(tmpDir, 'older-cli-strict-codex');
    fs.writeFileSync(binary, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "codex-cli 0.165.0"; exit 0; fi\nprintf '%s\\n' "$@" > "${argsFile}"\necho DONE\n`, { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({ codexPath: binary, workingDirectory: nonGitDir, resolveExecJson: () => false });
    await expect(provider.evaluate('hello', { model: 'gpt-6.2-astra' as 'capable', strictModelPin: true })).resolves.toBe('DONE');
    const args = fs.readFileSync(argsFile, 'utf8').split('\n');
    expect(args[args.indexOf('--model') + 1]).toBe('gpt-6.2-astra');
  });

  it('requires an explicit subscription account and refuses before spawning when the launch fence fails', async () => {
    const calls = path.join(tmpDir, 'fenced-triage-calls');
    const binary = path.join(tmpDir, 'fenced-triage-codex');
    fs.writeFileSync(binary, `#!/bin/sh\necho called >> "${calls}"\necho DONE\n`, { mode: 0o755 });
    const provider = new CodexCliIntelligenceProvider({ codexPath: binary, workingDirectory: nonGitDir });
    const requiredRoute = { framework: 'codex-cli' as const, modelId: 'gpt-6-astra' };
    await expect(provider.evaluate('triage', { model: 'gpt-6-astra', strictModelPin: true, requiredRoute }))
      .rejects.toThrow('required subscription account missing');
    await expect(provider.evaluate('triage', { model: 'gpt-6-astra', strictModelPin: true, requiredRoute,
      accountOverride: { accountId: 'pool-1', configHome: tmpDir }, launchGuard: () => false }))
      .rejects.toThrow('launch guard refused');
    const cancelled = new AbortController();
    cancelled.abort();
    let guardCalls = 0;
    await expect(provider.evaluate('triage', { model: 'gpt-6-astra', strictModelPin: true, requiredRoute,
      accountOverride: { accountId: 'pool-1', configHome: tmpDir }, signal: cancelled.signal,
      launchGuard: () => { guardCalls++; return true; } })).rejects.toThrow('launch guard refused');
    expect(guardCalls).toBe(0);
    expect(fs.existsSync(calls)).toBe(false);
  });
});

describe('CodexCliIntelligenceProvider — retired-model fallback', () => {
  function fallbackFixture(firstError: string, fallbackAlsoFails = false): { binary: string; calls: string } {
    const fixture = fs.mkdtempSync(path.join(tmpDir, 'retired-model-'));
    const calls = path.join(fixture, 'calls');
    const binary = path.join(fixture, 'fake-codex');
    fs.writeFileSync(binary, `#!/bin/sh
model=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "--model" ]; then model="$arg"; fi
  prev="$arg"
done
echo "$model" >> "${calls}"
if [ "$model" != "${CODEX_CHATGPT_FALLBACK_MODEL}" ]; then
  echo "${firstError}" >&2
  exit 1
fi
${fallbackAlsoFails ? 'echo "fallback failed" >&2\nexit 1' : 'echo "RECOVERED"\nexit 0'}
`, { mode: 0o755 });
    return { binary, calls };
  }

  function callsFrom(file: string): string[] {
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf-8').trim().split('\n') : [];
  }

  it('retries the exact ChatGPT model-retirement failure once on the known-good floor', async () => {
    const fixture = fallbackFixture(
      "Error 400: The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account.",
    );
    const models: string[] = [];
    const provider = new CodexCliIntelligenceProvider({ codexPath: fixture.binary });

    await expect(provider.evaluate('hi', {
      model: 'gpt-5.5',
      onModel: ({ model }) => models.push(model),
    })).resolves.toBe('RECOVERED');
    expect(callsFrom(fixture.calls)).toEqual(['gpt-5.5', CODEX_CHATGPT_FALLBACK_MODEL]);
    expect(models).toEqual(['gpt-5.5', CODEX_CHATGPT_FALLBACK_MODEL]);
  });

  it('does not change models inside one audited call with a strict model pin', async () => {
    const message = "Error 400: The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account.";
    const fixture = fallbackFixture(message);
    const provider = new CodexCliIntelligenceProvider({ codexPath: fixture.binary });

    await expect(provider.evaluate('hi', { model: 'gpt-5.5', strictModelPin: true }))
      .rejects.toThrow(message);
    expect(callsFrom(fixture.calls)).toEqual(['gpt-5.5']);
  });

  it.each([
    ['rate limit', 'Error 429: rate limit exceeded'],
    ['auth', 'Error 401: unauthorized'],
    ['different 400', 'Error 400: invalid request body'],
  ])('does not fall back on %s failures', async (_label, message) => {
    const fixture = fallbackFixture(message);
    const provider = new CodexCliIntelligenceProvider({ codexPath: fixture.binary });

    await expect(provider.evaluate('hi', { model: 'gpt-5.5' })).rejects.toThrow(message);
    expect(callsFrom(fixture.calls)).toEqual(['gpt-5.5']);
  });

  it('surfaces a fallback failure after exactly one retry', async () => {
    const fixture = fallbackFixture(
      "Error 400: The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account.",
      true,
    );
    const provider = new CodexCliIntelligenceProvider({ codexPath: fixture.binary });

    await expect(provider.evaluate('hi', { model: 'gpt-5.5' })).rejects.toThrow('fallback failed');
    expect(callsFrom(fixture.calls)).toEqual(['gpt-5.5', CODEX_CHATGPT_FALLBACK_MODEL]);
  });
});

describe('CodexCliIntelligenceProvider — clean-call (no identity, no hooks)', () => {
  // Regression: judgment calls must NOT run in the agent's project dir, or
  // codex loads the full ~26 KB AGENTS.md identity and fires the project's
  // .codex/hooks.json (session_start / etc.) on every call. They must run in
  // an empty instar-managed scratch dir — the Codex analog of the Claude
  // provider's `--setting-sources user`.

  function cdValue(args: string[]): string | undefined {
    const i = args.indexOf('--cd');
    return i >= 0 ? args[i + 1] : undefined;
  }

  it('runs in the instar scratch dir, NOT the passed workingDirectory', async () => {
    const provider = new CodexCliIntelligenceProvider({
      codexPath: fakeCodexPath,
      workingDirectory: nonGitDir,
    });

    const args = parseArgs(await provider.evaluate('classify: hello'));
    const cd = cdValue(args);

    expect(cd).toBeDefined();
    expect(cd).not.toBe(nonGitDir);
    expect(cd).toContain('instar-codex-intel-scratch');
  });

  it('the scratch dir exists and is empty — no AGENTS.md, no .codex hooks dir', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: fakeCodexPath });

    const args = parseArgs(await provider.evaluate('hi'));
    const cd = cdValue(args)!;

    expect(fs.existsSync(cd)).toBe(true);
    const entries = fs.readdirSync(cd);
    expect(entries).not.toContain('AGENTS.md');
    expect(entries).not.toContain('.codex');
  });

  it('hard-disables project-doc loading via -c project_doc_max_bytes=0', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: fakeCodexPath });

    const args = parseArgs(await provider.evaluate('hi'));
    const ci = args.indexOf('-c');

    expect(ci).toBeGreaterThanOrEqual(0);
    expect(args[ci + 1]).toBe('project_doc_max_bytes=0');
  });

  it('uses the same scratch dir across calls (stable, not per-call)', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: fakeCodexPath });

    const cd1 = cdValue(parseArgs(await provider.evaluate('a')));
    const cd2 = cdValue(parseArgs(await provider.evaluate('b')));

    expect(cd1).toBe(cd2);
  });

  it('creates the scratch dir with private (0700) permissions — not group/other accessible', async () => {
    // Security: a world-accessible scratch dir under /tmp could let another
    // local user plant a .codex/hooks.json that codex would then fire. mkdtemp
    // creates 0700; assert it stays that way.
    const provider = new CodexCliIntelligenceProvider({ codexPath: fakeCodexPath });
    const cd = cdValue(parseArgs(await provider.evaluate('hi')))!;

    const mode = fs.statSync(cd).mode & 0o777;
    expect(mode).toBe(0o700);
  });

  it('uses an unguessable (random-suffixed) dir name, not a fixed path', async () => {
    // A fixed name under world-writable /tmp could be pre-created/symlinked by
    // an attacker. The mkdtemp suffix makes the path unpredictable.
    const provider = new CodexCliIntelligenceProvider({ codexPath: fakeCodexPath });
    const cd = cdValue(parseArgs(await provider.evaluate('hi')))!;

    expect(path.basename(cd)).toMatch(/^instar-codex-intel-scratch-.+/);
    expect(cd).not.toBe(path.join(os.tmpdir(), 'instar-codex-intel-scratch'));
  });

  it('recreates the scratch dir if a tmp-reaper deleted it mid-process', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: fakeCodexPath });

    const cd1 = cdValue(parseArgs(await provider.evaluate('a')))!;
    SafeFsExecutor.safeRmSync(cd1, {
      recursive: true,
      force: true,
      operation: 'tests/unit/CodexCliIntelligenceProvider.test.ts:tmp-reaper-recovery',
    });
    expect(fs.existsSync(cd1)).toBe(false);

    const cd2 = cdValue(parseArgs(await provider.evaluate('b')))!;
    expect(fs.existsSync(cd2)).toBe(true);
  });
});
