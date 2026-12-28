// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/** commitInfo keeps apart: a release whose proof could not be read, and one that was read and is not right. The code host's program is a stand-in. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { buildDefaultServiceSeams } from '../../../src/localVerify/serviceSeams.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'serviceSeams-releaseUnread.test.ts' }); });

const sha = (c: string) => c.repeat(40);
const bot = { name: 'github-actions[bot]', email: 'github-actions[bot]@users.noreply.github.com' };

function commitInfo(fails: 'the parent' | 'the content' | 'nothing') {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'release-unread-'));
  dirs.push(bin);
  const commit = { sha: sha('a'), author: bot, committer: bot, subject: 'chore: release v1.2.3 [skip ci]', parents: [sha('b')], tree: sha('c'), files: [] };
  fs.writeFileSync(path.join(bin, 'gh'), ['#!/bin/sh', 'case "$2" in',
    `*/git/commits/*) ${fails === 'the parent' ? 'exit 1' : `echo '${JSON.stringify({ sha: sha('b'), tree: sha('d') })}'`} ;;`,
    `*/git/trees/*) ${fails === 'the content' ? 'exit 1' : `echo '{"sha":"'"\${2##*/}"'","truncated":false,"tree":[]}'`} ;;`,
    `*) echo '${JSON.stringify(commit)}' ;;`, 'esac', ''].join('\n'), { mode: 0o700 });
  return buildDefaultServiceSeams({ repo: 'o/r', resolveGitHubEnv: () => ({ PATH: bin }) }).commitInfo!(sha('a'));
}

it.each(['the parent', 'the content'] as const)('says so when %s of a release could not be read', async (what) => {
  const info = await commitInfo(what);
  expect(info).toMatchObject({ parents: [sha('b')], releaseUnread: true });
  expect(info).not.toHaveProperty('releaseDelta');
}, 20_000);

it('a release that was read and is not right carries neither a proof nor that word', async () => {
  const info = await commitInfo('nothing');
  expect(info).toMatchObject({ parents: [sha('b')], subject: 'chore: release v1.2.3 [skip ci]' });
  expect(info).not.toHaveProperty('releaseUnread');
  expect(info).not.toHaveProperty('releaseDelta');
}, 20_000);
