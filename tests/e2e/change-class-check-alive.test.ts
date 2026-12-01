// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * fix-classification: the change-class check is alive end to end. The status projection's check
 * runs the REAL safe-merge as `--check-only` in a child process (as the server does) against a
 * fake `gh`, and its result line becomes a verdict: pass for a PR with no shipped change, policy for
 * a shipped change with no Change class line.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installedChangeClassCheck } from '../../src/localVerify/localVerifyWiring.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SAFE_MERGE = path.resolve(__dirname, '../../scripts/safe-merge.mjs');
const HEAD = 'a'.repeat(40);
const MAIN = 'b'.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'change-class-check-alive.test.ts' }); });

function fakeGh(files: Array<{ filename: string }>, body: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-alive-'));
  dirs.push(dir);
  const table = {
    view: { state: 'OPEN', mergedAt: null, headRefOid: HEAD, baseRefName: 'main', reviewDecision: '', isDraft: false, author: { login: 'EchoOfDawn' }, isCrossRepository: false },
    pull: { number: 77, body, head: { sha: HEAD }, base: { ref: 'main' }, user: { login: 'EchoOfDawn' }, labels: [], created_at: '2026-12-20T00:00:00Z' },
    files,
  };
  fs.writeFileSync(path.join(dir, 'gh'), `#!/usr/bin/env node
const a = process.argv.slice(2);
const T = ${JSON.stringify(table)};
const say = (v) => { process.stdout.write(JSON.stringify(v)); process.exit(0); };
const p = a[1] || '';
if (a[0] === 'pr' && a[1] === 'view') say(T.view);
if (a[0] === 'api' && p === '--paginate') say([T.files]);
if (a[0] === 'api' && p.endsWith('/pulls/77')) say(T.pull);
if (a[0] === 'api' && p.endsWith('/commits/main')) say({ sha: '${MAIN}' });
if (a[0] === 'api' && p.includes('/pulls/77/files?')) say(p.endsWith('page=1') ? T.files : []);
if (a[0] === 'api' && p.includes('/contents/')) say({ encoding: 'base64', content: Buffer.from(p.includes('package.json') ? '{"files":["dist"]}' : '# R').toString('base64') });
if (a[0] === 'api' && p.includes('/pulls/77/commits')) say([{ sha: 'c'.repeat(40), commit: { message: 'x' } }]);
if (a[0] === 'api' && p.includes('/pulls?')) say([]);
if (a[0] === 'api' && p === 'graphql') say({ data: { repository: { pullRequest: { timelineItems: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } } });
if (a[0] === 'api' && p === 'user') say({ login: 'EchoOfDawn' });
say([]);
`, { mode: 0o755 });
  return dir;
}

function check(dir: string) {
  return installedChangeClassCheck('JKHeadley/instar', dir, SAFE_MERGE, () => ({ ...process.env, PATH: `${dir}:${process.env.PATH}`, INSTAR_MERGE_FLOOR: 'actions' }));
}

describe('the change-class check is alive (real safe-merge --check-only)', () => {
  it('a PR with no shipped change passes, and the requests are counted', async () => {
    const dir = fakeGh([{ filename: 'docs/a.md' }], 'no line');
    const out = await check(dir)(77);
    expect(out.verdict.state).toBe('pass');
    expect(out.rateLimited).toBe(false);
    expect(out.requests).toBeGreaterThan(3);
  }, 60_000);
  it('a shipped change with no Change class line is a policy verdict', async () => {
    const dir = fakeGh([{ filename: 'src/a.ts' }], 'no line');
    const out = await check(dir)(77);
    expect(out.verdict).toMatchObject({ state: 'policy', reason: expect.stringMatching(/no Change class: line.*src\/a\.ts/) });
  }, 60_000);
});
