/**
 * URL_PROVENANCE never touches the network. The text it reads can carry links from
 * anyone, so the check must not open, resolve or fetch an unproven link from this
 * machine: a request made on a link's say-so can reach private or metadata addresses
 * through redirects or DNS names. An unknown host is only reported (unchanged
 * advisory semantics); listed and own-tunnel hosts pass as before.
 *
 * Runs the REAL shipped template with VITEST removed (so no test-runner skip can hide
 * a call) and logging stubs for every common network client first on PATH. Every
 * assertion that a stub was never called is the network-free guarantee.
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
const NET_CLIENTS = ['curl', 'wget', 'nc', 'ncat', 'dig', 'nslookup', 'host', 'http', 'fetch'];
const dirs: string[] = [];

/** A temp dir of stub network clients that answer "200" and log every call. */
function stubClients(): { bin: string; log: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-url-net-'));
  dirs.push(dir);
  const log = path.join(dir, 'calls.log');
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  for (const name of NET_CLIENTS) {
    fs.writeFileSync(path.join(bin, name), `#!/bin/bash\necho "${name} $*" >> "${log}"\nprintf '200'\n`, { mode: 0o755 });
  }
  return { bin, log };
}

function run(message: string, stubs: { bin: string }, opts: { tunnelHost?: string; env?: Record<string, string> } = {}): string {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-url-project-'));
  dirs.push(project);
  if (opts.tunnelHost) {
    fs.mkdirSync(path.join(project, '.instar'));
    fs.writeFileSync(path.join(project, '.instar', 'config.json'), JSON.stringify({ tunnel: { hostname: opts.tunnelHost } }));
  }
  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_PROJECT_DIR: project, PATH: `${stubs.bin}:${process.env.PATH}`, ...(opts.env ?? {}) };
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

describe('convergence-check URL_PROVENANCE is network-free', () => {
  it('an unproven public link is reported and no network client is invoked', () => {
    const s = stubClients();
    expect(run('The progress page is https://someone.github.io/ladder/ for review.', s)).toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it('a made-up domain is still reported, with no network call', () => {
    const s = stubClients();
    expect(run('See https://deepsignal.xyz/report', s)).toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it('names that could point inside the network are never contacted', () => {
    const s = stubClients();
    const out = run(
      'Try http://192.168.1.10/admin http://printer.local/ http://box.internal/x http://0x7f000001/ http://metadata.example.test/latest/ https://rebind.example.org/',
      s,
    );
    expect(out).toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it('many unknown links in one message invoke no network client', () => {
    const s = stubClients();
    run('a https://a1.example.org/ b https://a2.example.org/ c https://a3.example.org/ d https://a4.example.org/', s);
    expect(calls(s.log)).toEqual([]);
  });

  it('the old INSTAR_URL_PROBE=1 switch cannot turn a request back on', () => {
    const s = stubClients();
    expect(run('See https://someone.github.io/ladder/', s, { env: { INSTAR_URL_PROBE: '1' } })).toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it('allow-listed hosts still pass, with no network call', () => {
    const s = stubClients();
    expect(run('PR at https://github.com/JKHeadley/instar/pull/1', s)).not.toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it('allows telegra.ph pages but not a lookalike subdomain', () => {
    const s = stubClients();
    expect(run('Read https://telegra.ph/our-page', s)).not.toContain('URL_PROVENANCE');
    expect(run('Read https://telegra.ph.example.com/our-page', s)).toContain('URL_PROVENANCE');
    expect(run('Read https://foreign.example.com/telegra.ph/our-page', s)).toContain('URL_PROVENANCE');
    expect(run('Read https://eviltelegra.ph/our-page', s)).toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it("the agent's own tunnel host and its sibling nodes still pass, with no network call", () => {
    const s = stubClients();
    const out = run('View https://echo.dawn-tunnel.dev/view/abc and https://echo-mini.dawn-tunnel.dev/view/def', s, { tunnelHost: 'echo.dawn-tunnel.dev' });
    expect(out).not.toContain('URL_PROVENANCE');
    expect(calls(s.log)).toEqual([]);
  });

  it('the shipped template contains no network client invocation in the URL check', () => {
    const src = fs.readFileSync(SCRIPT, 'utf-8');
    const start = src.indexOf('# 6. URL PROVENANCE');
    const end = src.indexOf('# 6b. CLAUDE-ARTIFACT LINK');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const code = src.slice(start, end).split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    for (const name of ['curl', 'wget', 'nc', 'dig', 'nslookup', 'urlopen', 'socket', 'getaddrinfo', 'gethostbyname']) {
      expect(code).not.toMatch(new RegExp(`(^|[^A-Za-z_.-])${name}([^A-Za-z_-]|$)`));
    }
  });

  // The notice must not tell the sender to make the request the check refuses to make:
  // the gate never inspects such a proof, so the retry would still be refused, and the
  // advice recreates the outbound request by hand. It points to provenance or omission.
  const NETWORK_ADVICE = /\b(curl|wget|fetch|resolves?|ping|open the (link|url)|visit)\b/i;

  it('the notice gives no network instruction and points to provenance or omission', () => {
    const s = stubClients();
    const out = run('See https://deepsignal.xyz/report', s);
    const notice = out.slice(out.indexOf('URL_PROVENANCE')).split('\n  - ')[0];
    expect(notice).toContain('URL_PROVENANCE');
    expect(notice).toContain('known provenance on a supported host');
    expect(notice).toContain('omit the unrecognized link');
    expect(notice).not.toMatch(NETWORK_ADVICE);
    expect(calls(s.log)).toEqual([]);
  });

  it('the inline fallback notice (PostUpdateMigrator) carries the same no-network wording', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/PostUpdateMigrator.ts'), 'utf-8');
    const line = src.split('\n').find((l) => l.includes('URL_PROVENANCE: Your message contains URLs'));
    expect(line).toBeDefined();
    expect(line).toContain('known provenance on a supported host');
    expect(line).toContain('omit the unrecognized link');
    expect(line).not.toMatch(NETWORK_ADVICE);
  });
});
