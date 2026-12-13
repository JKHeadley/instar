/**
 * Run `npm pack ... --json` and return the parsed file list, reading ONLY npm's JSON.
 *
 * `npm pack` runs the package's lifecycle scripts (`prepare: husky` here) even
 * with `--dry-run`, and their output goes to the same stdout as the JSON. With
 * HUSKY=0 in the environment (test runners set it), husky prints
 * "HUSKY=0 skip install" ahead of the JSON, and a bare JSON.parse fails (5 Dec
 * 2026: Mac Mini and Laptop, on bare main; in a beforeAll that surfaced only as
 * an empty suite failure with every case skipped).
 *
 * `--ignore-scripts` is passed and skips prepack/postpack, but npm 10.9 still
 * runs `prepare` during pack, so the flag alone is not enough. The JSON is
 * therefore read from npm's own document: npm prints it pretty, opening with
 * a line that is exactly "[" and closing with a line that is exactly "]".
 * Anything a script prints before or after is ignored. A failure names the
 * first bytes of stdout instead of a bare SyntaxError.
 */
import { execFileSync } from 'node:child_process';

export function npmPackJson<T = unknown>(cwd: string, args: readonly string[]): T {
  const fullArgs = ['pack', ...args.filter((a) => a !== '--json' && a !== '--ignore-scripts'), '--ignore-scripts', '--json'];
  let stdout = '';
  try {
    stdout = execFileSync('npm', fullArgs, {
      cwd,
      encoding: 'utf-8',
      // The --json file list is ~1 MB; the 1 MB default overflowed (ENOBUFS, CI 2026-07-08).
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    throw new Error(packFailure(fullArgs, err));
  }
  try {
    return extractPackJson(stdout) as T;
  } catch (err) {
    throw new Error(
      `npm ${fullArgs.join(' ')} did not print JSON (${(err as Error).message}); stdout starts: ${JSON.stringify(stdout.slice(0, 300))}; stdout ends: ${JSON.stringify(outputTail(stdout))}`,
    );
  }
}

/** Bound on each output tail a failure keeps. */
const TAIL_CHARS = 4000;

/** The last TAIL_CHARS of one captured stream, with credential-looking values masked. */
function outputTail(out: unknown): string {
  const text = typeof out === 'string' ? out : Buffer.isBuffer(out) ? out.toString('utf-8') : '';
  const tail = text.length > TAIL_CHARS ? `[${text.length - TAIL_CHARS} earlier chars cut]${text.slice(-TAIL_CHARS)}` : text;
  return tail
    // An Authorization value has a scheme and a payload (Bearer x, Basic x): mask the whole rest of the value.
    .replace(/(authorization)(["']?\s*[=:]\s*)[^\r\n"']*/gi, '$1$2[redacted]')
    .replace(/\b(bearer|basic)\s+[^\s"']+/gi, '$1 [redacted]')
    // user:password@ in a registry or tarball URL.
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@"']+@/gi, '$1[redacted]@')
    .replace(/(_authToken|_auth|token|password)(["']?\s*[=:]\s*["']?)[^\s"']+/gi, '$1$2[redacted]');
}

/**
 * Why npm pack failed, cause first: exit status, signal and error code, npm's first error line
 * (so a short record of the message still names the cause), then the tails of stderr and stdout.
 * npm with --json may print its error document on stdout, so both are kept. The environment is
 * never included. (npm-pack-templates-smoke failed in its beforeAll on 21 and 25 Nov, 27 Nov and
 * 10 Dec 2026 with no cause kept: the old message kept only the head of stderr.)
 */
export function packFailure(fullArgs: readonly string[], err: unknown): string {
  const e = (err ?? {}) as { status?: number | null; signal?: string | null; code?: string; stdout?: unknown; stderr?: unknown; message?: string };
  const stderr = outputTail(e.stderr);
  const stdout = outputTail(e.stdout);
  const npmError = stderr.split(/\r?\n/).find((l) => /^npm (error|ERR!)/.test(l)) ?? '';
  const fallback = !stderr && !stdout ? `; ${outputTail(String(e.message ?? '').split('\n')[0])}` : '';
  return `npm ${fullArgs.join(' ')} failed (exit ${e.status ?? 'none'}, signal ${e.signal ?? 'none'}, code ${e.code ?? 'none'}): `
    + `${npmError.slice(0, 200)}${fallback}\n--- stderr (last ${TAIL_CHARS} chars) ---\n${stderr}\n--- stdout (last ${TAIL_CHARS} chars) ---\n${stdout}`;
}

/** The JSON document npm pack --json printed, ignoring lifecycle-script lines around it. */
export function extractPackJson(stdout: string): unknown {
  const lines = stdout.split(/\r?\n/);
  const start = lines.findIndex((l) => l === '[' || l === '{');
  if (start < 0) return JSON.parse(stdout);
  const close = lines[start] === '[' ? ']' : '}';
  let end = -1;
  for (let i = lines.length - 1; i > start; i--) {
    if (lines[i] === close) { end = i; break; }
  }
  if (end < 0) return JSON.parse(stdout);
  return JSON.parse(lines.slice(start, end + 1).join('\n'));
}
