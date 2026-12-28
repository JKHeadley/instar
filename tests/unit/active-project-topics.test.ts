/** Which topics belong to a project that is still going (S1879), read from a real registry. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { InitiativeTracker, type InitiativeStatus } from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Reader = import('../../src/core/activeProjectTopics.js').ProjectRegistryReader;
const load = async () => (await import('../../src/core/activeProjectTopics.js')).ActiveProjectTopics;

describe('ActiveProjectTopics', () => {
  let dir: string; let registry: InitiativeTracker;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'active-projects-')); registry = new InitiativeTracker(dir); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/active-project-topics.test.ts:cleanup' }));
  const add = (id: string, topic: string, kind: 'project' | 'task' = 'project') =>
    registry.create({ id, title: id, description: 'invented', phases: [{ id: 'one', name: 'One' }], kind, telegramTopicId: topic });

  it('a new project protects its topic at once, a pause and each ending take it back at once', async () => {
    const topics = new (await load())(registry, () => 1000); // the clock stands: only reported changes count
    expect(topics.has(73)).toBe(false);
    await add('garden', '73');
    await add('a-task', '74', 'task');
    expect([topics.has(73), topics.has(74), topics.has(75)]).toEqual([true, false, false]);
    for (const status of ['paused', 'completed', 'archived', 'abandoned'] satisfies InitiativeStatus[]) {
      await registry.update('garden', { status });
      expect(topics.has(73), status).toBe(false);
      await registry.update('garden', { status: 'active' });
      expect(topics.has(73), `active again after ${status}`).toBe(true);
    }
    await registry.update('garden', { status: 'awaiting-user' });
    expect(topics.has(73)).toBe(true);
    await registry.update('garden', { telegramTopicId: '76' });
    expect([topics.has(73), topics.has(76)]).toEqual([false, true]);
  });

  it('a registry that cannot be read keeps the projects it last named, and adds nobody', async () => {
    let now = 0;
    let answer: () => ReturnType<Reader['list']> = () => [{ status: 'active', telegramTopicId: '73' }, { status: 'active', telegramTopicId: '77' }];
    let state = { loadError: null as string | null, dropped: 0 };
    const topics = new (await load())({ list: () => answer(), readStatus: () => state, onProjectAnchorChanged: () => () => {} }, () => now);
    expect(topics.has(73)).toBe(true);
    now += 61_000; answer = () => { throw new Error('locked'); };
    expect([topics.has(73), topics.has(74)]).toEqual([true, false]);
    // An incomplete read: 73 is not in it (kept), 77 is in it and paused (let go).
    now += 61_000; state = { loadError: null, dropped: 1 }; answer = () => [{ status: 'paused', telegramTopicId: '77' }];
    expect([topics.has(73), topics.has(77)]).toEqual([true, false]);
    // A complete read again: 73 is truly gone.
    now += 61_000; state = { loadError: null, dropped: 0 }; answer = () => [];
    expect(topics.has(73)).toBe(false);
  });
});
