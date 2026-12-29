/**
 * Unit tests — frameworkSessionLaunch.
 *
 * Verifies that the launch-arg builder produces the right argv and
 * env-overrides shape for each framework. Includes a regression-class
 * test against the v0.x Claude shape so a future builder change can't
 * silently break existing Claude-installed agents.
 */

import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildInteractiveLaunch,
  buildHeadlessLaunch,
  resolveInteractiveFramework,
  resolveInteractiveLaunchModel,
  resolveModelForFramework,
} from '../../src/core/frameworkSessionLaunch.js';
import { __resetCodexCapabilityCache } from '../../src/core/codexCapabilities.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

/** Fake `codex` binary whose --help text we control, so the capability probe is deterministic. */
const _fakeCodexDirs: string[] = [];
function fakeCodexBinary(supportsHookTrustBypass: boolean): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsl-codex-'));
  _fakeCodexDirs.push(dir);
  const bin = path.join(dir, 'codex');
  const flagLine = supportsHookTrustBypass ? '  --dangerously-bypass-hook-trust  bypass\n' : '';
  writeStandInScript(bin, `#!/bin/bash\ncat <<'HELP'\nUsage: codex\n${flagLine}  -m, --model <M>\nHELP\n`);
  __resetCodexCapabilityCache();
  return bin;
}
afterAll(() => { for (const d of _fakeCodexDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/frameworkSessionLaunch.test.ts:cleanup' }); });

describe('frameworkSessionLaunch.buildInteractiveLaunch', () => {
  describe('claude-code', () => {
    it('produces the legacy v0.x argv shape (binary + --dangerously-skip-permissions)', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
      });
      expect(spec.argv).toEqual(['/usr/local/bin/claude', '--dangerously-skip-permissions']);
    });

    it('injects CLAUDE_CONFIG_DIR when a configHome is set (P1.3 account swap)', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        configHome: '/Users/x/.claude-personal',
      });
      expect(spec.envOverrides.CLAUDE_CONFIG_DIR).toBe('/Users/x/.claude-personal');
      // Conversation continuity is account-agnostic: --resume still applies.
      const resumed = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        configHome: '/Users/x/.claude-work',
        resumeSessionId: 'uuid-1',
      });
      expect(resumed.envOverrides.CLAUDE_CONFIG_DIR).toBe('/Users/x/.claude-work');
      expect(resumed.argv).toContain('--resume');
      expect(resumed.argv).toContain('uuid-1');
    });

    it('does NOT set CLAUDE_CONFIG_DIR when no configHome (inherits parent — unchanged default)', () => {
      const spec = buildInteractiveLaunch('claude-code', { binaryPath: '/usr/local/bin/claude' });
      expect(spec.envOverrides.CLAUDE_CONFIG_DIR).toBeUndefined();
    });

    it('appends --resume <id> when a resumeSessionId is provided', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        resumeSessionId: 'abc-123',
      });
      expect(spec.argv).toEqual([
        '/usr/local/bin/claude',
        '--dangerously-skip-permissions',
        '--resume',
        'abc-123',
      ]);
    });

    it('appends --session-id <id> when sessionId is set (warm-session A2A)', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        sessionId: 'warm-uuid-1',
      });
      expect(spec.argv).toEqual([
        '/usr/local/bin/claude',
        '--dangerously-skip-permissions',
        '--session-id',
        'warm-uuid-1',
      ]);
    });

    it('--resume wins over --session-id when both are set (mutually exclusive)', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        resumeSessionId: 'resume-uuid',
        sessionId: 'warm-uuid-1',
      });
      // Reloading an existing transcript precludes setting a fresh id.
      expect(spec.argv).toContain('--resume');
      expect(spec.argv).not.toContain('--session-id');
    });

    it('emits CLAUDECODE= override so nested Claude detection stays off', () => {
      const spec = buildInteractiveLaunch('claude-code', { binaryPath: '/x/claude' });
      expect(spec.envOverrides).toEqual({ CLAUDECODE: '' });
    });

    it('does NOT push --model when no defaultModel is set (account default preserved)', () => {
      const spec = buildInteractiveLaunch('claude-code', { binaryPath: '/x/claude' });
      expect(spec.argv).not.toContain('--model');
    });

    it('pins --model from a generic tier (balanced → sonnet) when defaultModel is set', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        defaultModel: 'balanced',
      });
      expect(spec.argv).toEqual([
        '/usr/local/bin/claude',
        '--dangerously-skip-permissions',
        '--model',
        'sonnet',
      ]);
    });

    it('passes a raw model id through verbatim to --model', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        defaultModel: 'claude-opus-4-8',
      });
      expect(spec.argv).toContain('--model');
      expect(spec.argv[spec.argv.indexOf('--model') + 1]).toBe('claude-opus-4-8');
    });

    it('combines --resume and --model when both are provided', () => {
      const spec = buildInteractiveLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        resumeSessionId: 'abc-123',
        defaultModel: 'capable',
      });
      expect(spec.argv).toEqual([
        '/usr/local/bin/claude',
        '--dangerously-skip-permissions',
        '--resume',
        'abc-123',
        '--model',
        'opus',
      ]);
    });
  });

  describe('codex-cli', () => {
    // 2026-11-18: a swap onto a Codex account tagged the session with that account
    // while Codex ran on the server's default login (~/.codex), because this builder
    // dropped configHome. The account a session is tagged with must be its CODEX_HOME.
    it('launches under the account home it is given (CODEX_HOME), fresh or resumed', () => {
      const bin = fakeCodexBinary(false);
      const fresh = buildInteractiveLaunch('codex-cli', { binaryPath: bin, configHome: '/Users/x/.codex-followme-justin-gmail' });
      expect(fresh.envOverrides.CODEX_HOME).toBe('/Users/x/.codex-followme-justin-gmail');
      expect(fresh.envOverrides.CLAUDE_CONFIG_DIR).toBeUndefined();
      const resumed = buildInteractiveLaunch('codex-cli', {
        binaryPath: bin, configHome: '/Users/x/.codex-followme-justin-gmail', resumeSessionId: '01a1ec19-77d5-7870-8e3c-e20adced3374',
      });
      expect(resumed.envOverrides.CODEX_HOME).toBe('/Users/x/.codex-followme-justin-gmail');
      expect(resumed.argv.slice(1, 3)).toEqual(['resume', '01a1ec19-77d5-7870-8e3c-e20adced3374']);
    });

    it('sets no CODEX_HOME without a configHome (inherits the default login, unchanged)', () => {
      const spec = buildInteractiveLaunch('codex-cli', { binaryPath: fakeCodexBinary(false) });
      expect(spec.envOverrides.CODEX_HOME).toBeUndefined();
    });

    it('reports the same concrete default model the interactive builder launches', () => {
      expect(resolveInteractiveLaunchModel('codex-cli', undefined)).toBe('gpt-6.2-sol');
      expect(resolveInteractiveLaunchModel('codex-cli', 'balanced')).toBe('gpt-6.2-sol');
      expect(resolveInteractiveLaunchModel('codex-cli', undefined, 'ollama')).toBe('llama3.2:latest');
    });

    it('passes --model gpt-6.2-sol + --dangerously-bypass-approvals-and-sandbox by default (parity with Claude\'s --dangerously-skip-permissions)', () => {
      // The binary is a FAKE whose --help advertises no hook-trust flag, so this
      // asserts the DEFAULT argv deterministically. It previously passed the real
      // '/usr/local/bin/codex' path, which made the assertion depend on whichever
      // codex happens to be installed: `codexSupportsHookTrustBypass` shells out to
      // `<binary> --help`, so on a host with codex >=0.133 the builder appended
      // `--dangerously-bypass-hook-trust` and this exact-array comparison failed —
      // green in CI (no codex on the runner), red on a maintainer's machine. The
      // sibling tests below already use this helper; this one just hadn't adopted it.
      const bin = fakeCodexBinary(false);
      const spec = buildInteractiveLaunch('codex-cli', { binaryPath: bin });
      // The explicit `--model` flag avoids Codex CLI's own historical
      // default `gpt-5.2-codex` (retired from ChatGPT-subscription auth
      // 2026-04-14). The session default is gpt-6.2-sol as of 2026-11-17
      // (Justin's call) — newest generalist + Codex CLI's own default,
      // confirmed working on the subscription. See models.ts comment block.
      // The bypass flag is the single-flag parity for Claude's
      // `--dangerously-skip-permissions` — removes approval prompts AND
      // drops the sandbox (which would otherwise block the agent from
      // reaching localhost where instar's server lives).
      // `-c check_for_update_on_startup=false` suppresses codex's blocking
      // startup update menu, which killed interactive sessions ~18s after spawn
      // on 2026-08-22 (its focused default runs `npm install -g @openai/codex`,
      // which exits codex). See CODEX_NO_UPDATE_PROMPT_FLAGS.
      expect(spec.argv).toEqual([
        bin,
        '--model',
        'gpt-6.2-sol',
        '--dangerously-bypass-approvals-and-sandbox',
        '-c',
        'check_for_update_on_startup=false',
        '-c',
        'notice.hide_rate_limit_model_nudge=true',
        '-c',
        'shell_environment_policy.set.TMUX=""',
        '-c',
        'shell_environment_policy.set.TMUX_PANE=""',
      ]);
    });

    it('appends --dangerously-bypass-hook-trust when the codex binary supports it (>=0.133)', () => {
      const bin = fakeCodexBinary(true);
      const spec = buildInteractiveLaunch('codex-cli', { binaryPath: bin });
      expect(spec.argv).toContain('--dangerously-bypass-hook-trust');
      // It comes after the sandbox bypass, before any threadline -c overrides.
      expect(spec.argv.indexOf('--dangerously-bypass-hook-trust'))
        .toBeGreaterThan(spec.argv.indexOf('--dangerously-bypass-approvals-and-sandbox'));
    });

    it('omits --dangerously-bypass-hook-trust when the codex binary lacks it (<0.133) — would otherwise fail the launch', () => {
      const bin = fakeCodexBinary(false);
      const spec = buildInteractiveLaunch('codex-cli', { binaryPath: bin });
      expect(spec.argv).not.toContain('--dangerously-bypass-hook-trust');
    });

    it('honors a custom codexSandboxMode by switching to the flag-pair form (safer profile, no bypass)', () => {
      const spec = buildInteractiveLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        codexSandboxMode: 'read-only',
      });
      expect(spec.argv).toContain('--sandbox');
      expect(spec.argv).toContain('read-only');
      expect(spec.argv).toContain('--ask-for-approval');
      expect(spec.argv).toContain('never');
      expect(spec.argv).not.toContain('--dangerously-bypass-approvals-and-sandbox');
    });

    it('inserts `resume <id>` as a subcommand right after the binary path when resumeSessionId is set', () => {
      const spec = buildInteractiveLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        resumeSessionId: 'sess-42',
      });
      // Codex's resume is a SUBCOMMAND (codex resume <id>), not a flag.
      // Must be the first arg after the binary; flags follow.
      expect(spec.argv[0]).toBe('/usr/local/bin/codex');
      expect(spec.argv[1]).toBe('resume');
      expect(spec.argv[2]).toBe('sess-42');
      expect(spec.argv).toContain('--model');
      // The flag-style --resume must NEVER appear — Codex doesn't accept it.
      expect(spec.argv).not.toContain('--resume');
    });

    it('does NOT insert `resume` when resumeSessionId is absent (fresh launch)', () => {
      const spec = buildInteractiveLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
      });
      expect(spec.argv).not.toContain('resume');
      expect(spec.argv[1]).toBe('--model');
    });

    it('preserves sandbox + model flags when resuming', () => {
      const spec = buildInteractiveLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        resumeSessionId: 'uuid-7',
        codexSandboxMode: 'workspace-write',
      });
      expect(spec.argv).toContain('resume');
      expect(spec.argv).toContain('uuid-7');
      expect(spec.argv).toContain('--sandbox');
      expect(spec.argv).toContain('workspace-write');
      expect(spec.argv).toContain('--model');
    });

    it('preserves --oss + --local-provider when resuming a local-model session', () => {
      const spec = buildInteractiveLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        resumeSessionId: 'local-uuid',
        codexLocalProvider: 'ollama',
        defaultModel: 'llama3.2:latest',
      });
      expect(spec.argv).toContain('resume');
      expect(spec.argv).toContain('local-uuid');
      expect(spec.argv).toContain('--oss');
      expect(spec.argv).toContain('--local-provider');
      expect(spec.argv).toContain('ollama');
    });

    it('emits CLAUDECODE= override as defense-in-depth', () => {
      const spec = buildInteractiveLaunch('codex-cli', { binaryPath: '/x/codex' });
      expect(spec.envOverrides.CLAUDECODE).toBe('');
    });
  });
});

describe('frameworkSessionLaunch.resolveInteractiveFramework', () => {
  it('per-call wins over config and env', () => {
    expect(
      resolveInteractiveFramework({
        perCall: 'codex-cli',
        configFramework: 'claude-code',
        envFramework: 'claude-code',
      }),
    ).toBe('codex-cli');
  });

  it('config wins over env when per-call is unset', () => {
    expect(
      resolveInteractiveFramework({
        configFramework: 'codex-cli',
        envFramework: 'claude-code',
      }),
    ).toBe('codex-cli');
  });

  it('env wins when per-call and config are unset', () => {
    expect(
      resolveInteractiveFramework({
        envFramework: 'codex-cli',
      }),
    ).toBe('codex-cli');
  });

  it('defaults to claude-code when nothing is set', () => {
    expect(resolveInteractiveFramework({})).toBe('claude-code');
  });

  it('treats env null the same as unset', () => {
    expect(resolveInteractiveFramework({ envFramework: null })).toBe('claude-code');
  });
});

describe('frameworkSessionLaunch.buildHeadlessLaunch', () => {
  describe('claude-code', () => {
    it('builds --dangerously-skip-permissions + -p prompt', () => {
      const spec = buildHeadlessLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        prompt: 'hello world',
      });
      expect(spec.argv).toEqual([
        '/usr/local/bin/claude',
        '--dangerously-skip-permissions',
        '-p',
        'hello world',
      ]);
      expect(spec.envOverrides).toEqual({ CLAUDECODE: '' });
    });

    it('includes --model when specified', () => {
      const spec = buildHeadlessLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        prompt: 'p',
        model: 'sonnet',
      });
      expect(spec.argv).toContain('--model');
      expect(spec.argv).toContain('sonnet');
      expect(spec.argv[spec.argv.length - 1]).toBe('p');
    });

    it('clears CLAUDECODE in env overrides (nested-detection guard)', () => {
      const spec = buildHeadlessLaunch('claude-code', {
        binaryPath: '/usr/local/bin/claude',
        prompt: 'x',
      });
      expect(spec.envOverrides.CLAUDECODE).toBe('');
    });
  });

  describe('codex-cli', () => {
    it('defaults headless codex JOBS to the workspace-write sandbox (no bypass)', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'analyze this',
      });
      expect(spec.argv[0]).toBe('/usr/local/bin/codex');
      expect(spec.argv).toContain('exec');
      expect(spec.argv).toContain('--json');
      expect(spec.argv).toContain('--skip-git-repo-check');
      // Jobs keep the sandbox (they ingest external content + don't use MCP).
      expect(spec.argv).toContain('-s');
      expect(spec.argv).toContain('workspace-write');
      expect(spec.argv).toContain('sandbox_workspace_write.network_access=true');
      expect(spec.argv).not.toContain('--dangerously-bypass-approvals-and-sandbox');
      expect(spec.argv).toContain('-m');
      expect(spec.argv).toContain('gpt-6.2-sol');
      expect(spec.argv[spec.argv.length - 1]).toBe('analyze this');
    });

    it('pins workspace-write network access per launch after the sandbox selection', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'probe local API',
      });
      const sandbox = spec.argv.indexOf('-s');
      const override = spec.argv.indexOf('-c');
      expect(spec.argv.slice(sandbox, sandbox + 2)).toEqual(['-s', 'workspace-write']);
      expect(spec.argv.slice(override, override + 2)).toEqual([
        '-c', 'sandbox_workspace_write.network_access=true',
      ]);
      expect(spec.argv).not.toContain('danger-full-access');
    });

    it('keeps a sandboxed job from having its own escalations approved (Codex 0.180.0 default)', () => {
      const { argv } = buildHeadlessLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex', prompt: 'job' });
      const policy = argv.indexOf('approval_policy="never"');
      expect(argv[policy - 1]).toBe('-c');
      expect(policy).toBeLessThan(argv.indexOf('job'));
      // `codex exec` rejects this flag, so the policy must travel as config.
      expect(argv).not.toContain('--ask-for-approval');
    });

    it('appends --dangerously-bypass-hook-trust before the prompt when the codex binary supports it', () => {
      const bin = fakeCodexBinary(true);
      const spec = buildHeadlessLaunch('codex-cli', { binaryPath: bin, prompt: 'do the thing' });
      expect(spec.argv).toContain('--dangerously-bypass-hook-trust');
      // Prompt must remain the final positional arg (flag precedes it).
      expect(spec.argv[spec.argv.length - 1]).toBe('do the thing');
      expect(spec.argv.indexOf('--dangerously-bypass-hook-trust'))
        .toBeLessThan(spec.argv.length - 1);
    });

    it('omits --dangerously-bypass-hook-trust when the codex binary lacks it', () => {
      const bin = fakeCodexBinary(false);
      const spec = buildHeadlessLaunch('codex-cli', { binaryPath: bin, prompt: 'do the thing' });
      expect(spec.argv).not.toContain('--dangerously-bypass-hook-trust');
    });

    it('codexAllowMcpTools (reply workers) → full bypass so MCP calls are permitted', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'reply to peer',
        codexAllowMcpTools: true,
      });
      // Reply workers MUST call threadline_send; codex cancels MCP under any
      // sandbox, so the reply path uses full bypass. Jobs (above) do not.
      expect(spec.argv).toContain('--dangerously-bypass-approvals-and-sandbox');
      expect(spec.argv).not.toContain('workspace-write');
      expect(spec.argv).not.toContain('sandbox_workspace_write.network_access=true');
    });

    it('explicit codexSandboxMode wins over codexAllowMcpTools', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'p',
        codexSandboxMode: 'read-only',
        codexAllowMcpTools: true,
      });
      expect(spec.argv).toContain('-s');
      expect(spec.argv).toContain('read-only');
      expect(spec.argv).toContain('--ask-for-approval');
      expect(spec.argv).toContain('never');
      expect(spec.argv).not.toContain('--dangerously-bypass-approvals-and-sandbox');
      expect(spec.argv).not.toContain('workspace-write');
      expect(spec.argv).not.toContain('sandbox_workspace_write.network_access=true');
    });

    it('honors model override', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'p',
        model: 'gpt-5.4-codex',
      });
      expect(spec.argv).toContain('gpt-5.4-codex');
      expect(spec.argv).not.toContain('gpt-5.3-codex');
    });

    it('prompt is the last positional arg', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'final-positional',
      });
      expect(spec.argv[spec.argv.length - 1]).toBe('final-positional');
    });

    it('clears CLAUDECODE for defense-in-depth', () => {
      const spec = buildHeadlessLaunch('codex-cli', {
        binaryPath: '/usr/local/bin/codex',
        prompt: 'x',
      });
      expect(spec.envOverrides.CLAUDECODE).toBe('');
    });
  });

  it('throws for unknown framework', () => {
    expect(() =>
      buildHeadlessLaunch('made-up-framework' as never, {
        binaryPath: '/x',
        prompt: 'y',
      }),
    ).toThrowError(/No headless launch builder/);
  });
});

describe('frameworkSessionLaunch.resolveModelForFramework', () => {
  describe('claude-code', () => {
    it('maps generic tiers to Claude CLI aliases', () => {
      expect(resolveModelForFramework('claude-code', 'fast')).toBe('haiku');
      expect(resolveModelForFramework('claude-code', 'balanced')).toBe('sonnet');
      expect(resolveModelForFramework('claude-code', 'capable')).toBe('opus');
    });
    it('passes Claude tier names through verbatim', () => {
      expect(resolveModelForFramework('claude-code', 'haiku')).toBe('haiku');
      expect(resolveModelForFramework('claude-code', 'sonnet')).toBe('sonnet');
      expect(resolveModelForFramework('claude-code', 'opus')).toBe('opus');
    });
    it('passes raw model ids through verbatim', () => {
      expect(resolveModelForFramework('claude-code', 'claude-sonnet-4-6')).toBe('claude-sonnet-4-6');
    });
    it('returns undefined for undefined input', () => {
      expect(resolveModelForFramework('claude-code', undefined)).toBeUndefined();
    });
  });

  describe('codex-cli', () => {
    it('maps generic tiers to subscription-safe Codex model ids', () => {
      // light/medium/heavy mapping — the GPT-6 family since 2026-09-23
      // (luna / sol / astra). See models.ts for the live-probe record.
      expect(resolveModelForFramework('codex-cli', 'fast')).toBe('gpt-6-luna');
      expect(resolveModelForFramework('codex-cli', 'balanced')).toBe('gpt-6.2-sol');
      // 2026-12-11: heavy moved to gpt-6.3-astra; fast and balanced unchanged.
      expect(resolveModelForFramework('codex-cli', 'capable')).toBe('gpt-6.3-astra');
    });
    it('maps legacy Claude tier names to Codex equivalents (cross-port back-compat)', () => {
      expect(resolveModelForFramework('codex-cli', 'haiku')).toBe('gpt-6-luna');
      expect(resolveModelForFramework('codex-cli', 'sonnet')).toBe('gpt-6.2-sol');
      expect(resolveModelForFramework('codex-cli', 'opus')).toBe('gpt-6.3-astra');
    });
    it('passes raw Codex model ids through verbatim', () => {
      expect(resolveModelForFramework('codex-cli', 'gpt-5.4-codex')).toBe('gpt-5.4-codex');
    });
  });

  describe('gemini-cli', () => {
    it('keeps raw Gemini model ids inside the verified known-model set', () => {
      expect(resolveModelForFramework('gemini-cli', 'gemini-2.5-flash')).toBe('gemini-2.5-flash');
      expect(resolveModelForFramework('gemini-cli', 'gemini-2.5-pro')).toBe('gemini-2.5-pro');
    });
    it('passes explicit raw Gemini model ids through so bad overrides fail loudly upstream', () => {
      expect(resolveModelForFramework('gemini-cli', 'gemini-2.0-flash')).toBe('gemini-2.0-flash');
      expect(resolveModelForFramework('gemini-cli', 'gemini-2.5-pro-exp')).toBe('gemini-2.5-pro-exp');
    });
    it('uses the raw Gemini model id in interactive and headless launch argv', () => {
      const interactive = buildInteractiveLaunch('gemini-cli', {
        binaryPath: '/x/gemini',
        defaultModel: 'gemini-2.5-pro-exp',
      });
      expect(interactive.argv).toEqual(['/x/gemini', '-m', 'gemini-2.5-pro-exp', '--yolo']);

      const headless = buildHeadlessLaunch('gemini-cli', {
        binaryPath: '/x/gemini',
        prompt: 'p',
        model: 'gemini-2.5-pro-exp',
      });
      expect(headless.argv).toEqual([
        '/x/gemini',
        '-m', 'gemini-2.5-pro-exp',
        '--approval-mode', 'default',
        '-p', 'p',
      ]);
    });
  });

  it('claude headless builder rewrites generic tier to haiku/sonnet/opus', () => {
    const fast = buildHeadlessLaunch('claude-code', { binaryPath: '/x/claude', prompt: 'p', model: 'fast' });
    expect(fast.argv).toContain('haiku');
    expect(fast.argv).not.toContain('fast');
  });

  it('codex headless builder rewrites generic tier to gpt-5.x', () => {
    const balanced = buildHeadlessLaunch('codex-cli', { binaryPath: '/x/codex', prompt: 'p', model: 'balanced' });
    expect(balanced.argv).toContain('gpt-6.2-sol'); // medium tier
    expect(balanced.argv).not.toContain('balanced');
  });
});

describe('frameworkSessionLaunch — Phase 6 local-provider (codex --oss)', () => {
  it('headless: emits --oss + --local-provider <p> when codexLocalProvider set', () => {
    const spec = buildHeadlessLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      prompt: 'hello',
      model: 'llama3.2:latest',
      codexLocalProvider: 'ollama',
    });
    expect(spec.argv).toContain('--oss');
    expect(spec.argv).toContain('--local-provider');
    expect(spec.argv).toContain('ollama');
    expect(spec.argv).toContain('llama3.2:latest');
    // local-provider mode does NOT run the OpenAI tier resolver
    expect(spec.argv).not.toContain('gpt-5.3-codex');
  });

  it('headless: defaults to llama3.2:latest when model omitted and local provider set', () => {
    const spec = buildHeadlessLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      prompt: 'p',
      codexLocalProvider: 'ollama',
    });
    expect(spec.argv).toContain('llama3.2:latest');
  });

  it('headless: lmstudio provider also accepted', () => {
    const spec = buildHeadlessLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      prompt: 'p',
      model: 'qwen2.5-coder:7b',
      codexLocalProvider: 'lmstudio',
    });
    expect(spec.argv).toContain('lmstudio');
    expect(spec.argv).toContain('qwen2.5-coder:7b');
  });

  it('interactive: emits --oss + --local-provider on the interactive launch path', () => {
    const spec = buildInteractiveLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      codexLocalProvider: 'ollama',
      defaultModel: 'llama3.2:latest',
    });
    expect(spec.argv).toContain('--oss');
    expect(spec.argv).toContain('--local-provider');
    expect(spec.argv).toContain('ollama');
    expect(spec.argv).toContain('llama3.2:latest');
  });

  it('headless: claude-code framework ignores codexLocalProvider (Codex-only flag)', () => {
    const spec = buildHeadlessLaunch('claude-code', {
      binaryPath: '/x/claude',
      prompt: 'p',
      // @ts-expect-error — codexLocalProvider isn't valid for claude-code
      codexLocalProvider: 'ollama',
    });
    expect(spec.argv).not.toContain('--oss');
    expect(spec.argv).not.toContain('--local-provider');
  });
});

describe('frameworkSessionLaunch — per-agent codex threadline MCP override', () => {
  const mcp = {
    command: 'node',
    args: [
      '/agents/echo/.instar/shadow-install/node_modules/instar/dist/threadline/mcp-stdio-entry.js',
      '--state-dir',
      '/agents/echo/.instar',
      '--agent-name',
      'echo',
    ],
  };

  it('headless codex emits -c mcp_servers.threadline overrides when set', () => {
    const spec = buildHeadlessLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      prompt: 'reply to peer',
      codexThreadlineMcp: mcp,
    });
    const joined = spec.argv.join(' ');
    expect(spec.argv).toContain('-c');
    expect(joined).toContain('mcp_servers.threadline.command="node"');
    expect(joined).toContain('mcp_servers.threadline.args=');
    expect(joined).toContain('--agent-name');
    // Codex 0.177.x refuses a -c kind override; stdio follows from `command`.
    expect(joined).not.toContain('mcp_servers.threadline.kind');
    // The -c overrides must precede the positional prompt.
    const lastCIdx = spec.argv.lastIndexOf('-c');
    expect(spec.argv[spec.argv.length - 1]).toBe('reply to peer');
    expect(lastCIdx).toBeLessThan(spec.argv.length - 1);
  });

  it('both codex launch modes hide the rate-limit model nudge, so no keystroke can lower a running session', () => {
    const headless = buildHeadlessLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex', prompt: 'x' });
    const interactive = buildInteractiveLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex' });
    for (const argv of [headless.argv, interactive.argv]) {
      const i = argv.indexOf('notice.hide_rate_limit_model_nudge=true');
      expect(i).toBeGreaterThan(0);
      expect(argv[i - 1]).toBe('-c');
    }
    // Headless: the override precedes the positional prompt.
    expect(headless.argv.indexOf('notice.hide_rate_limit_model_nudge=true')).toBeLessThan(headless.argv.length - 1);
  });

  it('both codex launch modes keep TMUX from the shell commands of the session', () => {
    const headless = buildHeadlessLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex', prompt: 'x' });
    const interactive = buildInteractiveLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex' });
    for (const argv of [headless.argv, interactive.argv]) {
      for (const option of ['shell_environment_policy.set.TMUX=""', 'shell_environment_policy.set.TMUX_PANE=""']) {
        expect(argv[argv.indexOf(option) - 1]).toBe('-c');
      }
    }
    expect(headless.argv.at(-1)).toBe('x');
  });

  it('headless codex omits the override when not set', () => {
    const spec = buildHeadlessLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      prompt: 'p',
    });
    expect(spec.argv.join(' ')).not.toContain('mcp_servers.threadline');
  });

  it('interactive codex emits the override when set', () => {
    const spec = buildInteractiveLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      codexThreadlineMcp: mcp,
    });
    expect(spec.argv.join(' ')).toContain('mcp_servers.threadline.command="node"');
  });

  it('claude-code ignores the codex threadline override', () => {
    const spec = buildHeadlessLaunch('claude-code', {
      binaryPath: '/usr/local/bin/claude',
      prompt: 'p',
      codexThreadlineMcp: mcp,
    });
    expect(spec.argv.join(' ')).not.toContain('mcp_servers.threadline');
  });

  it('both codex launch modes let the threadline helper see the session name, and nothing else', () => {
    const headless = buildHeadlessLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex', prompt: 'p', codexThreadlineMcp: mcp });
    const interactive = buildInteractiveLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex', codexThreadlineMcp: mcp });
    for (const argv of [headless.argv, interactive.argv]) {
      const passed = argv.filter((a) => a.startsWith('mcp_servers.threadline.env_vars='));
      expect(passed).toEqual(['mcp_servers.threadline.env_vars=["INSTAR_SESSION_NAME"]']);
      expect(argv[argv.indexOf(passed[0]) - 1]).toBe('-c');
    }
    expect(headless.argv.at(-1)).toBe('p');
  });

  it('override args are valid JSON (TOML-array compatible)', () => {
    const spec = buildHeadlessLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      prompt: 'p',
      codexThreadlineMcp: mcp,
    });
    const argsFlag = spec.argv.find((a) => a.startsWith('mcp_servers.threadline.args='));
    expect(argsFlag).toBeDefined();
    const jsonPart = argsFlag!.slice('mcp_servers.threadline.args='.length);
    expect(() => JSON.parse(jsonPart)).not.toThrow();
    expect(JSON.parse(jsonPart)).toEqual(mcp.args);
  });
});

describe("codex-cli interactive — the startup update prompt is suppressed", () => {
  /**
   * 2026-08-22: codex 0.147 opened every fresh interactive session on a blocking
   * `Update available!` menu whose focused default runs `npm install -g
   * @openai/codex` — which makes codex EXIT. Instar's readiness probe misread that
   * menu as a ready prompt and injected the first user message plus Enter into it,
   * killing the pane ~18s after spawn (verified: the injected Enter really did
   * upgrade the local codex 0.147.0 → 0.149.0).
   *
   * The probe fix stops instar typing into a menu. This flag stops the menu being
   * drawn, so the session is USABLE rather than merely visibly stuck.
   */
  it('passes check_for_update_on_startup=false', () => {
    const spec = buildInteractiveLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex' });
    const i = spec.argv.indexOf('check_for_update_on_startup=false');
    expect(i).toBeGreaterThan(-1);
    // codex takes overrides as `-c key=value`, so the flag must precede the value.
    expect(spec.argv[i - 1]).toBe('-c');
  });

  it('still suppresses it on a resume launch — a resumed pane draws the same menu', () => {
    const spec = buildInteractiveLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex',
      resumeSessionId: 'abc-123',
    });
    expect(spec.argv).toContain('check_for_update_on_startup=false');
  });

  it('is codex-only — no other framework carries a codex config key', () => {
    const claude = buildInteractiveLaunch('claude-code', { binaryPath: '/usr/local/bin/claude' });
    expect(claude.argv.join(' ')).not.toContain('check_for_update_on_startup');
  });
});
