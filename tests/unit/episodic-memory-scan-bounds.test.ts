/**
 * EpisodicMemory scan bounds.
 *
 * getRecentActivity runs on every session start and compaction recovery, on
 * the server's main thread. These tests pin that it does not read digest
 * files in session directories untouched since the cutoff, that repeated
 * theme queries do not re-read every digest file, and that a recent folder
 * or a folder that gained one digest is not re-read in full.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EpisodicMemory } from '../../src/memory/EpisodicMemory.js';
import type { ActivityDigest } from '../../src/memory/EpisodicMemory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function digest(overrides: Partial<Omit<ActivityDigest, 'id'>>): Omit<ActivityDigest, 'id'> {
  return {
    sessionId: 'session-1',
    sessionName: 'test-session',
    startedAt: '2026-02-27T10:00:00Z',
    endedAt: '2026-02-27T10:30:00Z',
    summary: 'work',
    actions: [],
    entities: [],
    learnings: [],
    significance: 5,
    themes: ['development'],
    boundarySignal: 'task_complete',
    ...overrides,
  };
}

describe('EpisodicMemory scan bounds', () => {
  let dir: string;
  let memory: EpisodicMemory;
  let activitiesDir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'episodic-scan-'));
    memory = new EpisodicMemory({ stateDir: dir });
    activitiesDir = path.join(dir, 'episodes', 'activities');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/episodic-memory-scan-bounds.test.ts:cleanup' });
  });

  function digestReads(spy: ReturnType<typeof vi.spyOn>): number {
    return spy.mock.calls.filter(c => String(c[0]).startsWith(activitiesDir)).length;
  }

  it('getRecentActivity skips session directories older than the cutoff', () => {
    const now = Date.now();
    const old = new Date(now - 10 * 24 * 3600 * 1000);
    for (let i = 0; i < 5; i++) {
      memory.saveDigest(digest({
        sessionId: `old-${i}`,
        startedAt: new Date(old.getTime() - 60_000).toISOString(),
        endedAt: old.toISOString(),
      }));
      fs.utimesSync(path.join(activitiesDir, `old-${i}`), old, old);
    }
    const recentId = memory.saveDigest(digest({
      sessionId: 'fresh',
      startedAt: new Date(now - 120_000).toISOString(),
      endedAt: new Date(now - 60_000).toISOString(),
    }));

    const spy = vi.spyOn(fs, 'readFileSync');
    const recent = memory.getRecentActivity(24, 10);

    expect(recent.map(d => d.id)).toEqual([recentId]);
    expect(digestReads(spy)).toBe(1);
  });

  it('getRecentActivity still returns a recent digest added to a long-lived session', () => {
    const now = Date.now();
    const old = new Date(now - 10 * 24 * 3600 * 1000);
    memory.saveDigest(digest({ sessionId: 'long', startedAt: old.toISOString(), endedAt: old.toISOString() }));
    fs.utimesSync(path.join(activitiesDir, 'long'), old, old);
    const id = memory.saveDigest(digest({
      sessionId: 'long',
      startedAt: new Date(now - 120_000).toISOString(),
      endedAt: new Date(now - 60_000).toISOString(),
    }));

    expect(memory.getRecentActivity(24, 10).map(d => d.id)).toEqual([id]);
  });

  it('a second theme query reads only the matching digests', () => {
    for (let i = 0; i < 6; i++) {
      memory.saveDigest(digest({ sessionId: `s-${i}`, themes: [i === 0 ? 'Billing' : 'testing'] }));
    }
    expect(memory.getByTheme('billing')).toHaveLength(1);

    const spy = vi.spyOn(fs, 'readFileSync');
    const second = memory.getByTheme('billing');
    expect(second).toHaveLength(1);
    expect(second[0].themes).toEqual(['Billing']);
    expect(digestReads(spy)).toBe(1);
  });

  it('theme, significance and time-range queries see a digest saved after the index was built', () => {
    memory.saveDigest(digest({ sessionId: 's-a', themes: ['alpha'], significance: 2 }));
    expect(memory.getByTheme('beta')).toHaveLength(0);

    memory.saveDigest(digest({
      sessionId: 's-a',
      startedAt: '2026-03-01T10:00:00Z',
      endedAt: '2026-03-01T10:30:00Z',
      themes: ['beta'],
      significance: 9,
    }));

    expect(memory.getByTheme('beta')).toHaveLength(1);
    expect(memory.getBySignificance(8)).toHaveLength(1);
    expect(memory.getByTimeRange('2026-03-01T00:00:00Z', '2026-03-02T00:00:00Z')).toHaveLength(1);
  });

  it('getRecentActivity reads only the digests it returns once the index is built', () => {
    const now = Date.now();
    const ids: string[] = [];
    for (let i = 0; i < 50; i++) {
      ids.push(memory.saveDigest(digest({
        sessionId: 'fresh',
        startedAt: new Date(now - (i + 2) * 60_000).toISOString(),
        endedAt: new Date(now - (i + 1) * 60_000).toISOString(),
      })));
    }
    expect(memory.getRecentActivity(24, 10).map(d => d.id)).toEqual(ids.slice(0, 10));

    const spy = vi.spyOn(fs, 'readFileSync');
    expect(memory.getRecentActivity(24, 10).map(d => d.id)).toEqual(ids.slice(0, 10));
    expect(digestReads(spy)).toBe(10);
  });

  it('a digest saved into an indexed folder costs one new read, not a re-read of the folder', () => {
    for (let i = 0; i < 20; i++) {
      memory.saveDigest(digest({
        sessionId: 'busy',
        startedAt: `2026-02-27T10:${String(i).padStart(2, '0')}:00Z`,
        themes: [i === 0 ? 'billing' : 'testing'],
      }));
    }
    expect(memory.getByTheme('billing')).toHaveLength(1);
    memory.saveDigest(digest({ sessionId: 'busy', startedAt: '2026-02-27T11:00:00Z', themes: ['billing'] }));

    const spy = vi.spyOn(fs, 'readFileSync');
    expect(memory.getByTheme('billing')).toHaveLength(2);
    // The new file once (indexed and returned from the same read) plus the one older match.
    expect(digestReads(spy)).toBe(2);
  });

  it('digests saved in the same clock tick as the last folder stat are still returned', () => {
    const now = Date.now();
    const recent = (minutesAgo: number) => digest({
      sessionId: 'tick',
      startedAt: new Date(now - (minutesAgo + 1) * 60_000).toISOString(),
      endedAt: new Date(now - minutesAgo * 60_000).toISOString(),
      themes: ['alpha'],
    });
    const folder = path.join(activitiesDir, 'tick');
    // A whole-second mtime survives utimesSync exactly, so it can be put back below.
    const tick = new Date(Math.floor(now / 1000) * 1000);

    const first = memory.saveDigest(recent(3));
    const second = memory.saveDigest(recent(2));
    expect(memory.getRecentActivity(24, 10).map(d => d.id)).toEqual([second, first]);

    fs.utimesSync(folder, tick, tick);
    expect(memory.getByTheme('alpha')).toHaveLength(2);
    const third = memory.saveDigest(recent(1));
    fs.utimesSync(folder, tick, tick);

    expect(memory.getRecentActivity(24, 10).map(d => d.id)).toEqual([third, second, first]);
    expect(memory.getByTheme('alpha')).toHaveLength(3);
  });

  it('a digest file removed from an indexed folder drops out of query results', () => {
    memory.saveDigest(digest({ sessionId: 's-a', themes: ['alpha'] }));
    const goneId = memory.saveDigest(digest({ sessionId: 's-a', startedAt: '2026-02-27T11:00:00Z', themes: ['alpha'] }));
    expect(memory.getByTheme('alpha')).toHaveLength(2);
    SafeFsExecutor.safeUnlinkSync(path.join(activitiesDir, 's-a', `${goneId}.json`), { operation: 'tests/unit/episodic-memory-scan-bounds.test.ts:remove-digest' });
    // Linux stamps a directory with a coarse clock, so a removal a few ms after
    // the last stat can leave the mtime equal; move it so the test is not flaky.
    const later = new Date(Date.now() + 5000);
    fs.utimesSync(path.join(activitiesDir, 's-a'), later, later);
    expect(memory.getByTheme('alpha')).toHaveLength(1);
  });

  it('a digest with no themes list is indexed as having none instead of failing the query', () => {
    memory.saveDigest(digest({ sessionId: 's-old', themes: ['alpha'] }));
    const folder = path.join(activitiesDir, 's-old');
    const file = path.join(folder, fs.readdirSync(folder)[0]);
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
    delete raw.themes;
    fs.writeFileSync(file, JSON.stringify(raw));
    expect(() => memory.getByTheme('alpha')).not.toThrow();
    expect(memory.getBySignificance(1)).toHaveLength(1);
  });

  it('a session directory removed from disk drops out of query results', () => {
    memory.saveDigest(digest({ sessionId: 'gone', themes: ['alpha'] }));
    expect(memory.getByTheme('alpha')).toHaveLength(1);
    SafeFsExecutor.safeRmSync(path.join(activitiesDir, 'gone'), { recursive: true, force: true, operation: 'tests/unit/episodic-memory-scan-bounds.test.ts:remove-session' });
    expect(memory.getByTheme('alpha')).toHaveLength(0);
  });
});
