/**
 * URL_PROVENANCE honours its own advice: a link that actually opens is not a
 * confabulated domain (11 Dec 2026: the ladder progress page on a github.io host
 * answered 200 and was refused three times, because the check was a fixed host list
 * and nothing tested "confirm it resolves").
 *
 * Runs the REAL shipped template with a fake `curl` first on PATH, so no test reaches
 * the network. VITEST is removed from the child's environment so the probe runs.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(__dirname, '../../src/templates/scripts/convergence-check.sh');
const dirs: string[] = [];

/** A temp dir holding a fake curl that prints `code` and logs each call. */
function fakeCurl(code: string): { bin: string; log: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-url-probe-'));
  dirs.push(dir);
  const log = path.join(dir, 'calls.log');
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/bash\necho "$@" >> "${log}"\nprintf '%s' '${code}'\n`, { mode: 0o755 });
  return { bin, log };
}

function run(message: string, curl: { bin: string }, extra: Record<string, string> = {}): string {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-url-project-'));
  dirs.push(project);
  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_PROJECT_DIR: project, PATH: `${curl.bin}:${process.env.PATH}`, ...extra };
  delete env.VITEST;
  try {
    return execFileSync('bash', [SCRIPT], { input: message, env, encoding: 'utf-8' });
  } catch (err: unknown) {
    return (err as { stdout?: string }).stdout ?? '';
  }
}

function calls(log: string): string[] {
  return fs.existsSync(log) ? fs.readFileSync(log, 'utf-8').trim().split('\n').filter(Boolean) : [];
}

afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'convergence-check-url-resolves.test:cleanup' });
});

describe('convergence-check URL_PROVENANCE honours "confirm it resolves"', () => {
  const PAGE = 'The progress page is https://someone.github.io/ladder/ for review.';

  it('a link that answers 200 passes', () => {
    const c = fakeCurl('200');
    expect(run(PAGE, c)).not.toContain('URL_PROVENANCE');
    expect(calls(c.log)).toHaveLength(1);
  });

  it('a redirect (3xx) passes', () => {
    expect(run(PAGE, fakeCurl('301'))).not.toContain('URL_PROVENANCE');
  });

  it('a link that does not resolve (000) or answers 404 is still refused', () => {
    expect(run('See https://deepsignal.xyz/report', fakeCurl('000'))).toContain('URL_PROVENANCE');
    expect(run(PAGE, fakeCurl('404'))).toContain('URL_PROVENANCE');
  });

  it('never probes an IP literal or a private-network name', () => {
    const c = fakeCurl('200');
    const out = run('Try http://192.168.1.10/admin and http://printer.local/ and http://box.internal/x and http://0x7f000001/', c);
    expect(out).toContain('URL_PROVENANCE');
    expect(calls(c.log)).toEqual([]);
  });

  it('probes at most three links per message', () => {
    const c = fakeCurl('404');
    run('a https://a1.example.org/ b https://a2.example.org/ c https://a3.example.org/ d https://a4.example.org/', c);
    expect(calls(c.log)).toHaveLength(3);
  });

  it('INSTAR_URL_PROBE=0 turns the probe off', () => {
    const c = fakeCurl('200');
    expect(run(PAGE, c, { INSTAR_URL_PROBE: '0' })).toContain('URL_PROVENANCE');
    expect(calls(c.log)).toEqual([]);
  });

  it('allow-listed hosts are never probed', () => {
    const c = fakeCurl('200');
    run('PR at https://github.com/JKHeadley/instar/pull/1', c);
    expect(calls(c.log)).toEqual([]);
  });
});
