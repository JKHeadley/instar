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
    const e = err as { status?: number; stdout?: string; stderr?: string; message?: string };
    throw new Error(
      `npm ${fullArgs.join(' ')} failed (exit ${e.status ?? 'unknown'}): ${String(e.stderr ?? e.message ?? '').slice(0, 2000)}`,
    );
  }
  try {
    return extractPackJson(stdout) as T;
  } catch (err) {
    throw new Error(
      `npm ${fullArgs.join(' ')} did not print JSON (${(err as Error).message}); stdout starts: ${JSON.stringify(stdout.slice(0, 300))}`,
    );
  }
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
