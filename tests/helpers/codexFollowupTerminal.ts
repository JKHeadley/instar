import fs from 'node:fs';
import path from 'node:path';
import type { execFileSync as ExecFileSync } from 'node:child_process';

/**
 * In-process answers for the codex follow-up fixture's two synchronous tmux
 * environment reads (CODEX_HOME and INSTAR_FRAMEWORK).
 *
 * SessionManager reads each with a real subprocess and a 2-second deadline. On
 * a loaded runner the fixture's shell script could miss that deadline: a timed
 * out framework read falls back to the Claude path, and a timed out home read
 * resolves to null, so assertions failed for reasons unrelated to the code
 * under test. Only those exact argv shapes for a registered fixture tmux path
 * are answered here. Every other call reaches the real execFileSync, and the
 * on-disk fixture script stays in place for them.
 *
 * Consumers install it with a module mock in the test file (vi.mock is hoisted
 * per file, so it cannot live in the shared fixture):
 *
 *   vi.mock('node:child_process', async (importOriginal) => {
 *     const actual = await importOriginal<typeof import('node:child_process')>();
 *     const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
 *     return withCodexFollowupTerminal(actual);
 *   });
 */

interface Registration { tmuxSession: string; envFile: string }

const registrations = new Map<string, Registration>();
let installed = false;

export function isCodexFollowupTerminalInstalled(): boolean {
  return installed;
}

export function registerCodexFollowupTerminal(tmuxPath: string, tmuxSession: string, envFile: string): () => void {
  const key = path.resolve(tmuxPath);
  registrations.set(key, { tmuxSession, envFile });
  return () => { registrations.delete(key); };
}

class TerminalExit extends Error {
  constructor(readonly status: number, readonly stderr: string | Buffer, readonly stdout: string | Buffer) {
    super(`Command failed with exit status ${status}`);
  }
}

type Options = { encoding?: BufferEncoding | 'buffer' | null } | undefined;

function encode(text: string, options: Options): string | Buffer {
  const encoding = options?.encoding;
  return encoding && encoding !== 'buffer' ? text : Buffer.from(text);
}

/** Mirrors the fixture script: `$(cat runtime-env)` drops trailing newlines, then printf adds one. */
function answer(registration: Registration, key: string, options: Options): string | Buffer {
  if (key === 'INSTAR_FRAMEWORK') return encode('INSTAR_FRAMEWORK=codex-cli\n', options);
  const value = fs.readFileSync(registration.envFile, 'utf8').replace(/\n+$/, '');
  if (value === '!missing') throw new TerminalExit(1, encode('unknown variable: CODEX_HOME\n', options), encode('', options));
  if (value === '!error') throw new TerminalExit(2, encode('server unavailable\n', options), encode('', options));
  if (value === '!timeout') {
    throw Object.assign(new Error('tmux query timed out'), { code: 'ETIMEDOUT', status: null });
  }
  return encode(`${value}\n`, options);
}

export function codexFollowupExecFileSync(real: typeof ExecFileSync): typeof ExecFileSync {
  installed = true;
  return ((...callArgs: unknown[]) => {
    const [file, args, options] = callArgs;
    const registration = typeof file === 'string' ? registrations.get(path.resolve(file)) : undefined;
    if (registration && Array.isArray(args) && args.length === 4
      && args[0] === 'show-environment' && args[1] === '-t' && args[2] === `=${registration.tmuxSession}`
      && (args[3] === 'CODEX_HOME' || args[3] === 'INSTAR_FRAMEWORK')) {
      return answer(registration, args[3], options as Options);
    }
    return (real as (...a: unknown[]) => unknown)(...callArgs);
  }) as typeof ExecFileSync;
}

export function withCodexFollowupTerminal<T extends { execFileSync: typeof ExecFileSync; default?: unknown }>(actual: T): T {
  const execFileSync = codexFollowupExecFileSync(actual.execFileSync);
  const base = (actual.default ?? actual) as Record<string, unknown>;
  return { ...actual, execFileSync, default: { ...base, execFileSync } };
}
