/**
 * Unit test — old instar downloads leave npm's cache after an update, and nothing else does.
 *
 * Harm (2026-12-21): every release left a 47 MB download in a test machine's npm cache, which ran down
 * towards the free-space line where test runs stop starting.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cacheBeingWritten, dropOldCachedReleases, oldReleaseKeys, OLD_RELEASE_BUDGET_MS } from '../../src/core/npmCacheOldReleases.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { ProcessRow } from '../../src/monitoring/diskSteward/pruneCategories.js';

const REQ = 'make-fetch-happen:request-cache:https://registry.npmjs.org';
const key = (v: string) => `${REQ}/instar/-/instar-${v}.tgz`;
const INSTALLED = ['1.3.2301', '1.3.2308'] as const;

describe('oldReleaseKeys', () => {
  it('names only releases strictly older than both installed ones, oldest first', () => {
    const list = ['1.3.2308', '1.3.2305', '1.3.2301', '1.3.2300', '1.3.999', '1.2.9999', '1.3.2310'].map(key).join('\n');
    expect(oldReleaseKeys(list, INSTALLED)).toEqual([key('1.2.9999'), key('1.3.999'), key('1.3.2300')]);
  });

  it('keeps both sides after a downgrade, whichever order the versions come in', () => {
    const list = [key('1.3.2300'), key('1.3.2301'), key('1.3.2308')].join('\n');
    expect(oldReleaseKeys(list, ['1.3.2308', '1.3.2301'])).toEqual([key('1.3.2300')]);
  });

  it.each([
    ['the package index', `${REQ}/instar`],
    ['the second key of a download', 'pacote:tarball:instar@1.3.2000'],
    ['a scoped package with the same name', `${REQ}/@someone/instar/-/instar-1.0.0.tgz`],
    ['a package whose name starts the same', `${REQ}/instar-tools/-/instar-tools-1.0.0.tgz`],
    ['another package', `${REQ}/is-odd/-/is-odd-3.0.1.tgz`],
    ['a pre-release', `${REQ}/instar/-/instar-1.3.2000-dev.1.tgz`],
    ['another registry', 'make-fetch-happen:request-cache:https://npm.example.com/instar/-/instar-1.0.0.tgz'],
  ])('never names %s', (_what, line) => {
    expect(oldReleaseKeys(line, INSTALLED)).toEqual([]);
  });

  it.each(['unknown', '', 'latest'])('names nothing when an installed version reads "%s"', (bad) => {
    expect(oldReleaseKeys(key('1.0.0'), [bad, '1.3.2308'])).toEqual([]);
  });

  it('reads a development build as its release number, and Windows line ends', () => {
    expect(oldReleaseKeys(`${key('1.3.2214')}\r\n${key('1.3.2215')}\r\n`, ['1.3.2215-dev.49111661219001.ac3dec6403c8', '1.3.2308'])).toEqual([key('1.3.2214')]);
  });
});

describe('with a cache folder', () => {
  let root: string;
  let tmp: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'npm-cache-old-'));
    tmp = path.join(root, '_cacache', 'tmp');
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/npmCacheOldReleases.test.ts:cleanup' });
  });
  const entry = (name: string, ageMs: number, now: number) => {
    fs.mkdirSync(tmp, { recursive: true });
    fs.writeFileSync(path.join(tmp, name), 'x');
    fs.utimesSync(path.join(tmp, name), new Date(now - ageMs), new Date(now - ageMs));
  };

  describe('cacheBeingWritten', () => {
    it('is false without a tmp folder, and for a leftover older than two minutes', async () => {
      const now = 1_700_000_000_000;
      expect(await cacheBeingWritten(root, now)).toBe(false);
      entry('leftover', 121_000, now);
      expect(await cacheBeingWritten(root, now)).toBe(false);
    });
    it('is true for an entry changed within two minutes', async () => {
      const now = 1_700_000_000_000;
      entry('live', 120_000, now);
      expect(await cacheBeingWritten(root, now)).toBe(true);
    });
    it('is true when the tmp folder cannot be read', async () => {
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      fs.writeFileSync(tmp, 'a file where a folder belongs');
      expect(await cacheBeingWritten(root, Date.now())).toBe(true);
    });
  });

  describe('dropOldCachedReleases', () => {
    const list = [key('1.3.2299'), key('1.3.2300'), key('1.3.2301')].join('\n');
    const fake = (onClean?: (k: string) => void, cacheList = list) => vi.fn(async (args: string[]) => {
      if (args[1] === 'ls') return cacheList;
      if (args[0] === 'config') return `${root}\n`;
      onClean?.(args[2]);
      return '';
    });
    const idle = async (): Promise<ProcessRow[]> => [{ elapsedSec: 90_000, command: 'npm exec @playwright/mcp@latest' }];
    const cleaned = (npm: ReturnType<typeof fake>) => npm.mock.calls.map(([args]) => args).filter((a) => a[1] === 'clean').map((a) => a[2]);

    it('cleans one exact key per command and never the whole cache', async () => {
      const npm = fake();
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: idle })).toEqual({ found: 2, removed: 2 });
      expect(npm.mock.calls.map(([args]) => args)).toEqual([
        ['cache', 'ls'], ['config', 'get', 'cache'], ['cache', 'clean', key('1.3.2299')], ['cache', 'clean', key('1.3.2300')],
      ]);
    });

    it('does nothing more when there is nothing old', async () => {
      const npm = fake(undefined, key('1.3.2308'));
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: idle })).toEqual({ found: 0, removed: 0 });
      expect(npm).toHaveBeenCalledTimes(1);
    });

    it.each<[string, ProcessRow[] | null]>([
      ['an install past the 30 minutes the disk cleanup allows', [{ elapsedSec: 1801, command: 'npm install' }]],
      ['an install that has run for a day', [{ elapsedSec: 86_400, command: 'node /opt/npm/bin/npm-cli.js ci' }]],
      ['an install with its flags first', [{ elapsedSec: 7200, command: 'npm --prefix /tmp/example install' }]],
      ['an npx that is starting', [{ elapsedSec: 5, command: 'npm exec some-tool' }]],
      ['a process list that cannot be read', null],
    ])('removes nothing during %s', async (_what, rows) => {
      const npm = fake();
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: async () => rows })).toEqual({ found: 2, removed: 0, skipped: 'busy' });
      expect(cleaned(npm)).toEqual([]);
    });

    it('removes nothing while the cache is being written, whoever writes it', async () => {
      const npm = fake();
      entry('live', 1_000, Date.now());
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: idle })).toEqual({ found: 2, removed: 0, skipped: 'busy' });
      expect(cleaned(npm)).toEqual([]);
    });

    it('checks again before every removal, and stops when an install starts', async () => {
      const npm = fake();
      const reads: ProcessRow[][] = [[], [{ elapsedSec: 1, command: 'npm install' }]];
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: async () => reads.shift()! })).toEqual({ found: 2, removed: 1, skipped: 'busy' });
      expect(cleaned(npm)).toEqual([key('1.3.2299')]);
    });

    it('never throws: a failing list, clean or process read is reported, as is an unusable cache path', async () => {
      const boom = async () => { throw new Error('npm failed'); };
      expect(await dropOldCachedReleases(INSTALLED, { npm: boom, processes: idle })).toEqual({ found: 0, removed: 0, skipped: 'error' });
      expect(await dropOldCachedReleases(INSTALLED, { npm: fake(() => { throw new Error('npm failed'); }), processes: idle })).toEqual({ found: 2, removed: 0, skipped: 'error' });
      expect(await dropOldCachedReleases(INSTALLED, { npm: fake(), processes: boom })).toEqual({ found: 2, removed: 0, skipped: 'error' });
      const npm = vi.fn(async (args: string[]) => (args[1] === 'ls' ? list : 'undefined'));
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: idle })).toEqual({ found: 2, removed: 0, skipped: 'error' });
    });

    it('stops when its time is used up, by a removal or by the checks before one', async () => {
      let clock = Date.now();
      const start = clock;
      const slowClean = fake(() => { clock = start + OLD_RELEASE_BUDGET_MS; });
      expect(await dropOldCachedReleases(INSTALLED, { npm: slowClean, processes: idle, now: () => clock })).toEqual({ found: 2, removed: 1, skipped: 'out-of-time' });
      clock = start;
      const npm = fake();
      const slowCheck = async () => { clock = start + OLD_RELEASE_BUDGET_MS - 999; return []; };
      expect(await dropOldCachedReleases(INSTALLED, { npm, processes: slowCheck, now: () => clock })).toEqual({ found: 2, removed: 0, skipped: 'out-of-time' });
      expect(cleaned(npm)).toEqual([]);
    });
  });
});
