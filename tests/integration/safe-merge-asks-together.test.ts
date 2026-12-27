// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * The merge line's hand-off (`--expected-base-sha`): safe-merge asks its independent opening questions
 * at the same time, and keeps no answer for the final guard. The real script runs as an installed copy
 * against a stub agent server and a fake `gh` that notes when each call starts and ends. "At the same
 * time" is read from that order, not from a clock.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const SCRIPTS = path.resolve(__dirname, '../../scripts');
const REPO = 'JKHeadley/instar';
const HEAD = 'a'.repeat(40);
const MAIN = 'c'.repeat(40);
const PULL = `api repos/${REPO}/pulls/42`;
const FILES = `${PULL}/files`;
const FINAL_VIEW = 'pr view 42 final';
const DEPENDENTS = `api repos/${REPO}/pulls?state=open&base=`;

const FAKE_GH = String.raw`
const fs = require('fs');
const st = JSON.parse(fs.readFileSync(__dirname + '/state.json', 'utf8'));
const a = process.argv.slice(2), p = a.find((x) => x.startsWith('repos/')) || a[1] || '', fields = a[a.indexOf('--json') + 1] || '';
const final = a[0] === 'pr' && p === 'view' && fields.includes('labels');
const name = final ? 'pr view 42 final' : a.join(' ');
const note = (what) => fs.appendFileSync(__dirname + '/calls.log', JSON.stringify([what, name]) + '\n');
note('start');
const end = (code, text) => setTimeout(() => { note('end'); (code ? process.stderr : process.stdout).write(text); process.exitCode = code; }, 200);
const out = (v) => end(0, typeof v === 'string' ? v : JSON.stringify(v));
const once = __dirname + '/failed-once';
if (st.failOnce && name.includes(st.failOnce) && !fs.existsSync(once)) { fs.writeFileSync(once, ''); end(1, 'net/http: TLS handshake timeout'); }
else if (a[0] === 'pr' && p === 'merge') { fs.writeFileSync(__dirname + '/merged', ''); out('merged\n'); }
else if (a[0] === 'pr') {
  const merged = fs.existsSync(__dirname + '/merged');
  out({ state: merged ? 'MERGED' : 'OPEN', mergedAt: merged ? 'x' : null, headRefOid: final ? st.finalHead : st.head, headRefName: 'verify/group-20270102-01',
    baseRefName: 'main', baseRefOid: st.main, reviewDecision: '', isDraft: false, author: { login: 'EchoOfDawn', is_bot: false }, isCrossRepository: false, title: 'docs: a group', body: st.body, labels: [] });
}
else if (p === 'user') out({ login: 'EchoOfDawn' });
else if (p.includes('/files?')) out([[{ filename: 'docs/a.md', status: 'modified' }]]);
else if (p.includes('/commits?')) out([]);
else if (p.includes('/pulls?state=open')) out([[]]);
else if (p.endsWith('/protection')) end(1, 'gh: Not Found (HTTP 404)');
else if (p.endsWith('/branches/main') && p.includes('/rules/')) out([{ type: 'pull_request', parameters: { required_approving_review_count: 0, require_code_owner_review: true } }]);
else if (p.endsWith('/branches/main')) out({ name: 'main', protected: true });
else if (p.includes('CODEOWNERS')) out('/docs/STANDARDS-REGISTRY.md @JKHeadley\n');
else if (p.endsWith('/git/ref/heads/main')) out({ object: { sha: st.main } });
else if (/\/pulls\/\d+$/.test(p)) out({ state: 'open', draft: false, merged_at: null, body: st.body, user: { login: 'EchoOfDawn' },
  head: { ref: 'verify/group-20270102-01', sha: st.head, repo: { full_name: 'JKHeadley/instar' } }, base: { ref: 'main', repo: { full_name: 'JKHeadley/instar' } } });
else end(1, 'unexpected call: ' + name);
`;

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const c of cleanups.splice(0)) await c(); });

async function handOff(over: { finalHead?: string; failOnce?: string } = {}) {
  const record = {
    repo: REPO, pr: 42, headSha: HEAD, baseSha: MAIN, baseRefName: 'main', outcome: 'success',
    lanes: [{ name: 'unit', gating: true, files: 3, tests: 30, failed: 0, seconds: 9 }],
    harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
  };
  const server = http.createServer((req, res) => {
    const known = req.url?.startsWith('/local-verify/record') ? { record }
      : { floor: { configured: 'local', effective: 'local', reason: 'ok' }, mainHealth: { state: 'healthy', mainHead: MAIN } };
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(known));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  cleanups.push(() => new Promise<void>((r) => server.close(() => r())));

  const dir: string = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-merge-together-'));
  cleanups.push(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'safe-merge-asks-together.test.ts' }); });
  const installed = path.join(dir, '.instar/shadow-install/node_modules/instar/scripts');
  fs.mkdirSync(installed, { recursive: true }); fs.cpSync(SCRIPTS, installed, { recursive: true });
  fs.writeFileSync(path.join(dir, '.instar/config.json'), JSON.stringify({
    port: (server.address() as AddressInfo).port, authToken: 'test-token', monitoring: { greenPrAutoMerge: { floor: 'local', expectedGhLogin: 'EchoOfDawn' } },
  }));
  const body = `Members: #41\n\n## ELI16\n${'This explains the change in plain words for a reader. '.repeat(6)}\n`;
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ head: HEAD, finalHead: HEAD, main: MAIN, body, ...over }));
  fs.writeFileSync(path.join(dir, 'gh.cjs'), FAKE_GH);
  writeStandInScript(path.join(dir, 'gh'), `#!/bin/sh\nexec node '${dir}/gh.cjs' "$@"\n`);

  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}` };
  delete (env as Record<string, string | undefined>).INSTAR_MERGE_FLOOR;
  const child = spawn(process.execPath, [path.join(installed, 'safe-merge.mjs'), '42', '--squash', '--repo', REPO, '--match-head-commit', HEAD, '--expected-base-sha', MAIN], { env });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  await once(child, 'close');

  const events = fs.readFileSync(path.join(dir, 'calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as ['start' | 'end', string]);
  const calls = events.filter(([what]) => what === 'start').map(([, name]) => name);
  let open = 0;
  let most = 0;
  for (const [what] of events) { open += what === 'start' ? 1 : -1; most = Math.max(most, open); }
  const line = stdout.split('\n').filter((l) => l.startsWith('safe-merge-result: ')).pop() ?? '';
  return { calls, most, stderr, result: line ? JSON.parse(line.slice('safe-merge-result: '.length)).result : null };
}
const times = (calls: string[], start: string) => calls.filter((c) => c.startsWith(start)).length;

describe('safe-merge asks its independent questions at the same time', () => {
  it('lands with one opening question each, and asks the change and main anew right before the merge', async () => {
    const { calls, most, result, stderr } = await handOff();
    expect(result, stderr).toBe('merged');
    expect(most).toBeGreaterThanOrEqual(5);
    // Every check still has its question, now once: files, member, rules, branch, protection, code owners, login, commits.
    for (const q of [FILES, `api repos/${REPO}/pulls/41`, `api repos/${REPO}/rules/branches/main`, `api repos/${REPO}/branches/main/protection`,
      `api repos/${REPO}/contents/.github/CODEOWNERS`, 'api user', `${PULL}/commits`, 'pr view 42 --repo JKHeadley/instar --json headRefOid']) expect(times(calls, q), q).toBe(1);
    const merge = calls.findIndex((c) => c.startsWith('pr merge'));
    const dependents = calls.findIndex((c) => c.startsWith(DEPENDENTS));
    expect(dependents).toBeGreaterThan(0);
    expect(calls.slice(dependents + 1, merge).sort()).toEqual([`api repos/${REPO}/git/ref/heads/main`, FINAL_VIEW]);
  }, 60_000);

  it('a head that moves after the opening answers is refused by the final guard', async () => {
    const { calls, result } = await handOff({ finalHead: 'd'.repeat(40) });
    expect(result).toBe('refused:stacked-base-moved');
    expect(times(calls, 'pr merge')).toBe(0);
  }, 60_000);

  it('a question that fails is not kept: its check asks again and the change lands', async () => {
    const { calls, result, stderr } = await handOff({ failOnce: '/files?' });
    expect(result, stderr).toBe('merged');
    expect(times(calls, `${FILES}?per_page=100 --paginate`) + times(calls, 'api --paginate --slurp')).toBeGreaterThanOrEqual(2);
  }, 60_000);
});
