import { it, expect, vi } from 'vitest';
import type { Router } from 'express';
import { mountProjectMomentumStopgapRoutes } from '../../src/server/projectMomentumStopgapRoutes.js';

const key = 'telegram:712';
const now = Date.parse('2030-02-01T00:00:00Z');
const past = { words: 'Plant seeds', due: '2030-01-01T00:00:00Z' };
const next = { words: 'Measure yield', due: '2030-02-02T00:00:00Z' };
const goal = { goal: 'Grow rice', goalOrigin: 'yours', origin: 'proposed-by-us' };

async function watch(steps: unknown[], failed = false, fields: Record<string, unknown> = goal) {
  let answer: any;
  let read!: () => Promise<void>;
  const router = {
    get(path: string, handler: Function) {
      if (path.endsWith('/coverage')) read = () => handler({}, { set: () => {}, json: (v: unknown) => { answer = v; } });
    },
    post() {},
  } as unknown as Router;
  const milestones = vi.fn(async () => ({ schemaVersion: 1, projects: { [key]: { ...fields, steps } } }));
  const topic = { conversationKey: key, title: 'Rice' };
  mountProjectMomentumStopgapRoutes(router, {
    enabled: () => true, ready: () => true, bearerOk: () => true, now: () => now,
    readUnion: () => ({ complete: true, entries: [] }), intervalMs: 120000,
    turnState: async () => 'idle', isOwnerPaused: (k) => k === 'telegram:713',
    apply: () => { throw Error('No wake'); },
    watch: {
      visible: () => true,
      registry: () => ({
        topics: [topic, { ...topic, paused: { at: null } }, topic, { ...topic, conversationKey: 'telegram:713' },
          { ...topic, conversationKey: 'telegram:714', paused: { at: null } }, { ...topic, conversationKey: 'telegram:715' }],
        couldNotCheck: failed ? ['records'] : [],
      }),
      milestones, measurement: () => ({ state: 'ok', counts: [], headline: 'Five plants', asOf: past.due }),
    },
  });
  await read();
  expect(milestones).toHaveBeenCalledTimes(1);
  return answer.watch;
}

it('counts active topics once and keeps the next proposal distinct from the goal', async () => {
  expect(await watch([{ ...next, due: '2031-01-01T00:00:00Z' }, past, next])).toMatchObject({
    watched: 1, missing: 1, projects: [
      { key, goalOrigin: 'yours', step: { ...next, origin: 'proposed-by-us', timing: 'upcoming' },
        measurement: { headline: 'Five plants', asOf: past.due }, lastAssessmentAt: null },
      { key: 'telegram:715', source: 'missing' },
    ],
  });
});

it('shows the last overdue step and keeps undated work undated', async () => {
  expect((await watch([past, { ...past, due: '2029-12-01T00:00:00Z' }])).projects[0].step)
    .toMatchObject({ ...past, timing: 'overdue' });
  expect((await watch([{ words: 'Wait for rain', due: null }])).projects[0].step)
    .toMatchObject({ due: null, timing: 'undated' });
});

it('distinguishes a damaged entry from an unknown roster', async () => {
  expect(await watch([{ ...past, due: 'yesterday' }])).toMatchObject({ watched: 0, missing: 1, couldNotCheck: [key], projects: [{ key, source: 'unreadable' }, { source: 'missing' }] });
  expect(await watch([next], true)).toMatchObject({ watched: null, missing: null, projects: [] });
});

it('accepts an attributed step without a goal and rejects partial or unknown attributions', async () => {
  const blank = { goal: null, goalOrigin: null, origin: 'yours' };
  for (const fields of [blank, { origin: 'yours' }]) {
    const result = await watch([next], false, fields);
    expect(result.watched).toBe(1);
    expect(result.projects[0]).toMatchObject({ source: 'shared', step: { origin: 'yours' } });
    expect(result.projects[0]).not.toHaveProperty('goal');
    expect(result.projects[0]).not.toHaveProperty('goalOrigin');
  }
  for (const fields of [{ ...blank, goal: 'Harvest' }, { ...blank, goalOrigin: 'yours' },
    { ...goal, goalOrigin: 'unknown' }, { ...goal, origin: 'unknown' }]) {
    const result = await watch([next], false, fields);
    expect(result.projects[0]).toEqual({ key, source: 'unreadable' });
    expect(result.couldNotCheck).toEqual([key]);
  }
});
