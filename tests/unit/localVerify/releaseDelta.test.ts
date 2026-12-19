import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { releaseDelta, releaseVersion } from '../../../src/localVerify/releaseDelta.js';

const bot = 'github-actions[bot] <github-actions[bot]@users.noreply.github.com>';
const subject = 'chore: release v1.3.2216 [skip ci]';
it('requires the exact publisher identity on both fields and a release subject', () => {
  expect(releaseVersion(subject, bot, bot)).toBe('1.3.2216');
  expect(releaseVersion(subject, 'other', bot)).toBeNull();
  expect(releaseVersion(subject, bot, 'other')).toBeNull();
  expect(releaseVersion('chore: release v1.3.2216', bot, bot)).toBeNull();
});

function fixture(fault = '') {
  const objects = new Map<string, string>();
  const read = async (path: string) => objects.get(path) ?? null;
  function blob(path: string, text: string) {
    const sha = createHash('sha1').update('blob ' + Buffer.byteLength(text) + '\0').update(text).digest('hex');
    objects.set('blobs/' + sha, JSON.stringify({ sha, encoding: 'base64', content: Buffer.from(text).toString('base64') }));
    return { path, mode: '100644', type: 'blob', sha };
  }
  function tree(path: string, rows: ReturnType<typeof blob>[]) {
    const sha = createHash('sha1').update(JSON.stringify(rows)).digest('hex');
    objects.set('trees/' + sha, JSON.stringify({ sha, tree: rows, truncated: fault === 'truncated' && path === 'next' }));
    return { path, mode: '040000', type: 'tree', sha };
  }
  function root(released: boolean, preview = false) {
    const version = released ? '1.3.2216' : '1.3.2215';
    const manifest = { name: 'test', version };
    const pkg = blob('package.json', JSON.stringify({ ...manifest, script: released && fault === 'script' }, null, 2));
    const lock = blob('package-lock.json', JSON.stringify({ ...manifest, packages: { '': manifest, dependency: released && fault === 'lock' } }, null, 2));
    const notes = [blob('.gitkeep', '')];
    if (!released) for (let i = 0; i < 565; i++) notes.push(blob(i + '.md', 'note'));
    if (preview) notes.push(blob('new.md', 'new'));
    const upgrades = [tree('next', notes)];
    if (released) upgrades.push(blob(version + '.md', preview && fault === 'overlap' ? 'other' : 'guide'));
    if (released && fault === 'mode') lock.mode = '100755';
    if (released && fault === 'code') upgrades.push(blob('run.js', 'code'));
    return tree('', [pkg, lock, tree('upgrades', upgrades)]).sha;
  }
  return { proof: () => releaseDelta(read, root(false), root(true), '1.3.2216'),
    preview: () => releaseDelta(read, root(false, true), root(true, true)) };
}

it('checks all 568 changes and preserves unrelated notes in a merge preview', async () => {
  const f = fixture();
  const digest = await f.proof();
  expect(digest).toMatch(/^[a-f0-9]{64}$/);
  expect(await f.preview()).toBe(digest);
  expect(await fixture('overlap').preview()).not.toBe(digest);
});
it.each(['script', 'lock', 'code', 'mode', 'truncated'])('refuses %s even beyond the commit list', async fault => {
  expect(await fixture(fault).proof()).toBeNull();
});

it('reports why it gave no delta to an optional sink, without changing the answer', async () => {
  const before = 'a'.repeat(40);
  const after = 'b'.repeat(40);
  const why: string[] = [];
  expect(await releaseDelta(async () => null, before, after, undefined, (w) => why.push(w))).toBeNull();
  expect(why).toEqual(['incomplete tree']);
  // A sink that throws never turns the refusal into anything else.
  expect(await releaseDelta(async () => null, before, after, undefined, () => { throw new Error('sink'); })).toBeNull();
});
