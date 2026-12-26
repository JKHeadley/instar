/**
 * InitiativeTracker unit tests (legacy JSON-storage mode).
 *
 * Covers (legacy / TaskFlow-disabled) behavior:
 *  - CRUD lifecycle (create, get, list, update, remove)
 *  - Validation (id format, unique, phase required)
 *  - Phase status transitions (startedAt/completedAt timestamps,
 *    currentPhaseIndex recalculation, auto-complete when all done)
 *  - Persistence across instances (atomic write + reload)
 *  - Digest scan: stale / needs-user / ready-to-advance / next-check-due
 *  - Ordering (list sorted by lastTouchedAt DESC)
 *
 * TaskFlow-enabled behavior is covered in
 * `tests/unit/initiative-tracker-taskflow.test.ts`.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  InitiativeTracker,
  STALE_THRESHOLD_MS,
} from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let tmpDir: string;
let tracker: InitiativeTracker;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'initiatives-test-'));
  tracker = new InitiativeTracker(tmpDir);
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/InitiativeTracker.test.ts:32' });
});

function baseInput(id = 'demo') {
  return {
    id,
    title: 'Demo Initiative',
    description: 'A worked example for tests.',
    phases: [
      { id: 'plan', name: 'Plan' },
      { id: 'build', name: 'Build' },
      { id: 'ship', name: 'Ship' },
    ],
  };
}

describe('InitiativeTracker — CRUD', () => {
  it('keeps the time of a pause until the record is something else, and takes a known earlier one', async () => {
    await tracker.create(baseInput());
    const before = Date.now();
    const at = (await tracker.update('demo', { status: 'paused' })).pausedAt!;
    expect(Date.parse(at)).toBeGreaterThanOrEqual(before);
    expect((await tracker.update('demo', { status: 'paused', description: 'Another aim.' })).pausedAt).toBe(at);
    await tracker.update('demo', { pausedAt: '2026-01-05T09:00:00-08:00' });
    expect(new InitiativeTracker(tmpDir).get('demo')!.pausedAt).toBe('2026-01-05T17:00:00.000Z');
    for (const bad of ['soon', '2999-01-01T00:00:00Z']) await expect(tracker.update('demo', { pausedAt: bad })).rejects.toThrow(/pausedAt/);
    expect((await tracker.update('demo', { status: 'active' })).pausedAt).toBeUndefined();
    await expect(tracker.update('demo', { pausedAt: '2026-01-05T17:00:00Z' })).rejects.toThrow(/paused record/);
  });
  it('creates an initiative with sane defaults', async () => {
    const created = await tracker.create(baseInput());
    expect(created.id).toBe('demo');
    expect(created.status).toBe('active');
    expect(created.phases).toHaveLength(3);
    expect(created.phases[0].status).toBe('pending');
    expect(created.currentPhaseIndex).toBe(0);
    expect(created.needsUser).toBe(false);
    expect(created.blockers).toEqual([]);
    expect(created.links).toEqual([]);
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it('rejects duplicate ids', async () => {
    await tracker.create(baseInput());
    await expect(tracker.create(baseInput())).rejects.toThrow(/already exists/);
  });

  it('rejects invalid id format', async () => {
    await expect(tracker.create({ ...baseInput(), id: 'Bad_ID' })).rejects.toThrow();
    await expect(tracker.create({ ...baseInput(), id: '-leading-dash' })).rejects.toThrow();
    await expect(tracker.create({ ...baseInput(), id: '' })).rejects.toThrow();
  });

  it('rejects empty phases array', async () => {
    await expect(tracker.create({ ...baseInput(), phases: [] })).rejects.toThrow(/at least one phase/);
  });

  it('lists initiatives sorted by lastTouchedAt DESC', async () => {
    await tracker.create(baseInput('a'));
    await new Promise((r) => setTimeout(r, 5));
    await tracker.create(baseInput('b'));
    await new Promise((r) => setTimeout(r, 5));
    await tracker.update('a', { description: 'touched' });
    const listed = tracker.list();
    expect(listed.map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('filters list by status', async () => {
    await tracker.create(baseInput('a'));
    await tracker.create(baseInput('b'));
    await tracker.update('b', { status: 'archived' });
    expect(tracker.list({ status: 'active' }).map((i) => i.id)).toEqual(['a']);
    expect(tracker.list({ status: 'archived' }).map((i) => i.id)).toEqual(['b']);
  });

  it('update() modifies fields and bumps timestamps', async () => {
    const created = await tracker.create(baseInput());
    await new Promise((r) => setTimeout(r, 5));
    const updated = await tracker.update('demo', {
      title: 'Renamed',
      needsUser: true,
      needsUserReason: 'decide scope',
    });
    expect(updated.title).toBe('Renamed');
    expect(updated.needsUser).toBe(true);
    expect(updated.needsUserReason).toBe('decide scope');
    expect(updated.updatedAt > created.updatedAt).toBe(true);
  });

  it('update() clears nullable fields when set to null', async () => {
    await tracker.create({ ...baseInput(), nextCheckAt: '2099-01-01T00:00:00.000Z' });
    const cleared = await tracker.update('demo', { nextCheckAt: null });
    expect(cleared.nextCheckAt).toBeUndefined();
  });

  it('remove() deletes and returns true', async () => {
    await tracker.create(baseInput());
    expect(await tracker.remove('demo')).toBe(true);
    expect(tracker.get('demo')).toBeUndefined();
  });

  it('remove() returns false for unknown id', async () => {
    expect(await tracker.remove('ghost')).toBe(false);
  });
});

describe('InitiativeTracker — phase transitions', () => {
  it('marks startedAt when phase first goes in-progress', async () => {
    await tracker.create(baseInput());
    const updated = await tracker.setPhaseStatus('demo', 'plan', 'in-progress');
    expect(updated.phases[0].status).toBe('in-progress');
    expect(updated.phases[0].startedAt).toBeDefined();
    expect(updated.phases[0].completedAt).toBeUndefined();
  });

  it('marks completedAt when phase first goes done', async () => {
    await tracker.create(baseInput());
    const updated = await tracker.setPhaseStatus('demo', 'plan', 'done');
    expect(updated.phases[0].completedAt).toBeDefined();
  });

  it('advances currentPhaseIndex past completed phases', async () => {
    await tracker.create(baseInput());
    const a = await tracker.setPhaseStatus('demo', 'plan', 'done');
    expect(a.currentPhaseIndex).toBe(1);
    const b = await tracker.setPhaseStatus('demo', 'build', 'done');
    expect(b.currentPhaseIndex).toBe(2);
  });

  it('marks initiative completed when all phases are done', async () => {
    await tracker.create(baseInput());
    await tracker.setPhaseStatus('demo', 'plan', 'done');
    await tracker.setPhaseStatus('demo', 'build', 'done');
    const final = await tracker.setPhaseStatus('demo', 'ship', 'done');
    expect(final.status).toBe('completed');
    expect(final.currentPhaseIndex).toBe(2);
  });

  it('reverts to active when a completed initiative has a phase reopened', async () => {
    await tracker.create(baseInput());
    await tracker.setPhaseStatus('demo', 'plan', 'done');
    await tracker.setPhaseStatus('demo', 'build', 'done');
    await tracker.setPhaseStatus('demo', 'ship', 'done');
    const reopened = await tracker.setPhaseStatus('demo', 'ship', 'in-progress');
    expect(reopened.status).toBe('active');
  });

  it('throws on unknown phase id', async () => {
    await tracker.create(baseInput());
    await expect(tracker.setPhaseStatus('demo', 'ghost', 'done')).rejects.toThrow(/not found/);
  });

  it('throws on unknown initiative id', async () => {
    await expect(tracker.setPhaseStatus('ghost', 'plan', 'done')).rejects.toThrow(/not found/);
  });
});

describe('InitiativeTracker — persistence', () => {
  it('round-trips through a second instance', async () => {
    await tracker.create(baseInput());
    await tracker.setPhaseStatus('demo', 'plan', 'done');
    const reloaded = new InitiativeTracker(tmpDir);
    const fetched = reloaded.get('demo');
    expect(fetched).toBeDefined();
    expect(fetched!.phases[0].status).toBe('done');
    expect(fetched!.currentPhaseIndex).toBe(1);
  });

  it('writes to initiatives.json in stateDir', async () => {
    await tracker.create(baseInput());
    const raw = JSON.parse(fs.readFileSync(path.join(tmpDir, 'initiatives.json'), 'utf-8'));
    expect(raw.initiatives).toHaveLength(1);
    expect(raw.initiatives[0].id).toBe('demo');
  });

  it('tolerates missing state file on construction', () => {
    const fresh = new InitiativeTracker(path.join(tmpDir, 'does-not-exist'));
    expect(fresh.list()).toEqual([]);
  });

  it('tolerates corrupt state file without throwing', () => {
    fs.writeFileSync(path.join(tmpDir, 'initiatives.json'), '{not valid json');
    // Constructor should swallow parse errors and behave like empty state.
    const fresh = new InitiativeTracker(tmpDir);
    expect(fresh.list()).toEqual([]);
  });
});

describe('InitiativeTracker — digest', () => {
  it('emits needs-user items first', async () => {
    await tracker.create({
      ...baseInput('a'),
      needsUser: true,
      needsUserReason: 'pick scope',
    });
    const d = tracker.digest();
    expect(d.items).toHaveLength(1);
    expect(d.items[0].reason).toBe('needs-user');
    expect(d.items[0].detail).toBe('pick scope');
  });

  it('emits ready-to-advance when current phase is done but more remain', async () => {
    await tracker.create(baseInput('a'));
    await tracker.setPhaseStatus('a', 'plan', 'done');
    const d = tracker.digest();
    expect(d.items).toHaveLength(1);
    expect(d.items[0].reason).toBe('ready-to-advance');
    expect(d.items[0].detail).toMatch(/Plan.*Build/);
  });

  it('emits stale when lastTouchedAt is older than STALE_THRESHOLD_MS', async () => {
    await tracker.create(baseInput('a'));
    const future = new Date(Date.now() + STALE_THRESHOLD_MS + 60_000);
    const d = tracker.digest(future);
    expect(d.items).toHaveLength(1);
    expect(d.items[0].reason).toBe('stale');
  });

  it('emits next-check-due when nextCheckAt is in the past', async () => {
    const pastISO = new Date(Date.now() - 60_000).toISOString();
    await tracker.create({ ...baseInput('a'), nextCheckAt: pastISO });
    const d = tracker.digest();
    expect(d.items).toHaveLength(1);
    expect(d.items[0].reason).toBe('next-check-due');
  });

  it('does NOT emit for completed initiatives', async () => {
    await tracker.create(baseInput('a'));
    await tracker.setPhaseStatus('a', 'plan', 'done');
    await tracker.setPhaseStatus('a', 'build', 'done');
    await tracker.setPhaseStatus('a', 'ship', 'done');
    const d = tracker.digest();
    expect(d.items).toHaveLength(0);
  });

  it('does NOT emit for archived initiatives', async () => {
    await tracker.create(baseInput('a'));
    await tracker.update('a', { status: 'archived' });
    const future = new Date(Date.now() + STALE_THRESHOLD_MS * 10);
    expect(tracker.digest(future).items).toHaveLength(0);
  });

  it('returns empty items when everything is healthy', async () => {
    await tracker.create(baseInput('a'));
    const d = tracker.digest();
    expect(d.items).toEqual([]);
  });

  it('feedback-linked Initiatives never get per-item ready-to-advance/stale flags; one summary line instead (feedback-triage-and-execution §2)', async () => {
    for (const id of ['fa', 'fb', 'fc']) {
      await tracker.create({ ...baseInput(id), feedbackWorkKey: `feedback-work:${id}:1` });
      await tracker.setPhaseStatus(id, 'plan', 'done');
    }
    await tracker.create(baseInput('plain'));
    await tracker.setPhaseStatus('plain', 'plan', 'done');
    const d = tracker.digest(new Date(Date.now() + STALE_THRESHOLD_MS + 60_000));
    const feedback = d.items.filter((i) => i.reason === 'feedback-summary');
    expect(feedback).toHaveLength(1);
    expect(feedback[0].detail).toMatch(/3 active feedback work items \(3 past triage\)/);
    expect(feedback[0].detail).toContain('/feedback-factory/triage/queue');
    expect(d.items.filter((i) => ['fa', 'fb', 'fc'].includes(i.initiativeId))).toHaveLength(0);
    expect(d.items.find((i) => i.initiativeId === 'plain')?.reason).toBe('ready-to-advance');
  });
});

describe('InitiativeTracker — failed save', () => {
  it('leaves memory unchanged when the update never reaches disk', async () => {
    const { vi } = await import('vitest');
    await tracker.create(baseInput('durable'));
    const before = tracker.get('durable')!;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('disk full'); });
    await expect(tracker.update('durable', { title: 'Unsaved', ifMatch: before.version })).rejects.toThrow('disk full');
    spy.mockRestore();
    expect(tracker.get('durable')?.title).toBe(before.title);
    expect(tracker.get('durable')?.version).toBe(before.version);
    expect(new InitiativeTracker(tmpDir).get('durable')?.title).toBe(before.title);
    const retry = await tracker.update('durable', { title: 'Saved', ifMatch: before.version });
    expect(retry.title).toBe('Saved');
  });
});
