/**
 * EpisodicMemory boot warm-up of the digest index.
 *
 * The first theme query after a restart used to read and parse every digest on
 * the server's main thread (20.9 s on the Studio, 12 Dec 2026 05:40 PT). These
 * pin that, while the background warm-up runs, a theme query reads no digest of a
 * never-indexed folder synchronously; that the warm-up lets the event loop turn;
 * and that once it is done the answers equal a cold synchronous read.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EpisodicMemory } from '../../src/memory/EpisodicMemory.js';
import type { ActivityDigest } from '../../src/memory/EpisodicMemory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function digest(sessionId: string, i: number): Omit<ActivityDigest, 'id'> {
  const start = new Date(Date.UTC(2026, 1, 1, 0, i)).toISOString();
  const end = new Date(Date.UTC(2026, 1, 1, 0, i, 30)).toISOString();
  return {
    sessionId, sessionName: sessionId, startedAt: start, endedAt: end, summary: `work ${i}`,
    actions: [], entities: [], learnings: [], significance: (i % 9) + 1,
    themes: i % 2 ? ['deployment'] : ['testing'], boundarySignal: 'task_complete',
  };
}

const SESSIONS = 60;
const PER = 5;

describe('EpisodicMemory digest index warm-up', () => {
  let dir: string;
  let activitiesDir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'episodic-warm-'));
    activitiesDir = path.join(dir, 'episodes', 'activities');
    const writer = new EpisodicMemory({ stateDir: dir });
    for (let s = 0; s < SESSIONS; s++) for (let i = 0; i < PER; i++) writer.saveDigest(digest(`s-${s}`, i));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/episodic-memory-index-warmup.test.ts:cleanup' });
  });

  it('a theme query during the warm-up reads no never-indexed digest synchronously', () => {
    const memory = new EpisodicMemory({ stateDir: dir }); // a fresh boot: the index is empty
    const warm = memory.startIndexWarmup(() => {});
    const spy = vi.spyOn(fs, 'readFileSync');
    memory.getByTheme('deployment');
    const digestReads = spy.mock.calls.filter((c) => String(c[0]).startsWith(activitiesDir)).length;
    expect(digestReads).toBe(0);
    return warm;
  });

  it('the warm-up lets the event loop turn between files', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    let turned = false;
    setImmediate(() => { turned = true; });
    let doneBeforeTurn = false;
    const warm = memory.startIndexWarmup(() => {}).then(() => { doneBeforeTurn = !turned; });
    await warm;
    expect(turned).toBe(true);
    expect(doneBeforeTurn).toBe(false);
  });

  it('once warm, queries equal a cold synchronous read and read no file to filter', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    await memory.startIndexWarmup(() => {});
    const cold = new EpisodicMemory({ stateDir: dir }); // no warm-up: the ordinary synchronous path
    const ids = (ds: ActivityDigest[]) => ds.map((d) => d.id).sort();
    expect(ids(memory.getByTheme('deployment'))).toEqual(ids(cold.getByTheme('deployment')));
    expect(memory.getByTheme('deployment')).toHaveLength(SESSIONS * Math.floor(PER / 2));
    const spy = vi.spyOn(fs, 'readFileSync');
    memory.getByTheme('nothing-matches');
    expect(spy.mock.calls.filter((c) => String(c[0]).startsWith(activitiesDir)).length).toBe(0);
  });

  it('a digest written during the warm-up is found once it is done', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const warm = memory.startIndexWarmup(() => {});
    memory.saveDigest({ ...digest('s-new', 0), themes: ['late-theme'] });
    await warm;
    expect(memory.getByTheme('late-theme')).toHaveLength(1);
  });

  it('recent activity during the warm-up still reads recently modified folders', () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const now = new Date();
    memory.saveDigest({ ...digest('s-recent', 0), startedAt: new Date(now.getTime() - 60_000).toISOString(), endedAt: now.toISOString() });
    const fresh = new EpisodicMemory({ stateDir: dir });
    const warm = fresh.startIndexWarmup(() => {});
    expect(fresh.getRecentActivity(24, 10).map((d) => d.sessionId)).toContain('s-recent');
    return warm;
  });

  /** Hold the async read of the first digest in `folder` AFTER its bytes were read, until released. */
  function pauseAfterRead(folder: string) {
    const real = fs.promises.readFile.bind(fs.promises);
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let hit!: () => void;
    const reached = new Promise<void>((r) => { hit = r; });
    let first = true;
    vi.spyOn(fs.promises, 'readFile').mockImplementation((async (...args: Parameters<typeof fs.promises.readFile>) => {
      const data = await real(...args);
      if (first && String(args[0]).includes(`${path.sep}${folder}${path.sep}`)) { first = false; hit(); await gate; }
      return data;
    }) as typeof fs.promises.readFile);
    return { reached, release };
  }

  it('a digest appended to a folder while its async read is paused is kept (the older listing is not published)', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const p = pauseAfterRead('s-0');
    const warm = memory.startIndexWarmup(() => {});
    await p.reached;
    const now = new Date();
    memory.saveDigest({ ...digest('s-0', 99), themes: ['appended-late'], startedAt: new Date(now.getTime() - 1000).toISOString(), endedAt: now.toISOString() });
    // A recent-cutoff query indexes the changed folder synchronously, with the new digest.
    expect(memory.getRecentActivity(24, 10).some((d) => d.themes.includes('appended-late'))).toBe(true);
    p.release();
    await warm;
    expect(memory.getByTheme('appended-late')).toHaveLength(1);
    expect(memory.getByTheme('deployment').filter((d) => d.sessionId === 's-0')).toHaveLength(Math.floor(PER / 2));
  });

  it('a folder deleted while its async read is paused is not re-added', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const p = pauseAfterRead('s-1');
    const warm = memory.startIndexWarmup(() => {});
    await p.reached;
    SafeFsExecutor.safeRmSync(path.join(activitiesDir, 's-1'), { recursive: true, force: true, operation: 'tests/unit/episodic-memory-index-warmup.test.ts:delete-folder' });
    p.release();
    await warm;
    let found: ActivityDigest[] = [];
    expect(() => { found = memory.getByTheme('deployment'); }).not.toThrow();
    expect(found.some((d) => d.sessionId === 's-1')).toBe(false);
    expect(found).toHaveLength((SESSIONS - 1) * Math.floor(PER / 2));
  });

  it('a transient read failure leaves that folder to the synchronous path once the warm-up settles', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const real = fs.promises.readFile.bind(fs.promises);
    let failed = false;
    vi.spyOn(fs.promises, 'readFile').mockImplementation((async (...args: Parameters<typeof fs.promises.readFile>) => {
      if (!failed && String(args[0]).includes(`${path.sep}s-2${path.sep}`)) { failed = true; throw new Error('EIO injected'); }
      return real(...args);
    }) as typeof fs.promises.readFile);
    await memory.startIndexWarmup(() => {});
    expect(failed).toBe(true);
    expect(memory.getByTheme('deployment').filter((d) => d.sessionId === 's-2')).toHaveLength(Math.floor(PER / 2));
  });

  it('a read that never settles stops deferring at the bound; queries read cold folders synchronously again', async () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const real = fs.promises.readFile.bind(fs.promises);
    vi.spyOn(fs.promises, 'readFile').mockImplementation(((...args: Parameters<typeof fs.promises.readFile>) => {
      if (String(args[0]).includes(`${path.sep}s-3${path.sep}`)) return new Promise(() => {}); // never settles
      return real(...args);
    }) as typeof fs.promises.readFile);
    let bounded!: () => void;
    const boundHit = new Promise<void>((r) => { bounded = r; });
    void memory.startIndexWarmup((m) => { if (m.includes('bound')) bounded(); }, { boundMs: 30 });
    await boundHit;
    expect(memory.getByTheme('deployment')).toHaveLength(SESSIONS * Math.floor(PER / 2));
  });

  it('a steady warm-up longer than the bound is finished, and the next query reads no digest synchronously', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const memory = new EpisodicMemory({ stateDir: dir });
      const real = fs.promises.readFile.bind(fs.promises);
      // Every read takes 20 ms of the faked clock: 6 s in all, with a bound of 100 ms.
      vi.spyOn(fs.promises, 'readFile').mockImplementation((async (...args: Parameters<typeof fs.promises.readFile>) => {
        const data = await real(...args);
        vi.advanceTimersByTime(20);
        return data;
      }) as typeof fs.promises.readFile);
      const logged: string[] = [];
      await memory.startIndexWarmup((m) => { logged.push(m); }, { boundMs: 100 });
      expect(logged).toEqual([]);
      const spy = vi.spyOn(fs, 'readFileSync');
      expect(memory.getByTheme('no digest has this theme')).toEqual([]);
      expect(spy.mock.calls.filter((c) => String(c[0]).startsWith(activitiesDir))).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('startIndexWarmup is idempotent', () => {
    const memory = new EpisodicMemory({ stateDir: dir });
    const a = memory.startIndexWarmup(() => {});
    expect(memory.startIndexWarmup(() => {})).toBe(a);
    return a;
  });
});
