/**
 * Tier 1 unit tests — the evolution fast-track lane (PROP-969, Dawn cross-pollination).
 *
 * Covers EvolutionManager.getFastTrackItems() and getSessionBrief(): the
 * in-session half of overdue-action handling. Both sides of every decision
 * boundary are exercised, because the whole value of the lane is that it fires
 * when it should and stays quiet when it should not — a surfacing block that
 * cries wolf gets skipped, and one that never fires is indistinguishable from
 * a dead one.
 *
 * Real EvolutionManager over a real tmpdir state file, no mocks (repo policy).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EvolutionManager } from '../../src/core/EvolutionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { ActionItem } from '../../src/core/types.js';

const HOUR = 3_600_000;

let dir: string;
let evolution: EvolutionManager;

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * HOUR).toISOString();
}

/** Where EvolutionManager keeps the action queue under a given stateDir. */
function actionQueuePath(): string {
  return path.join(dir, 'state', 'evolution', 'action-queue.json');
}

/** Create an action, then force the fields addAction() does not accept directly. */
function seed(input: {
  title: string;
  dueBy?: string;
  tags?: string[];
  status?: ActionItem['status'];
  completedAt?: string;
  context?: string;
  priority?: ActionItem['priority'];
}): ActionItem {
  const created = evolution.addAction({
    title: input.title,
    description: `${input.title} — seeded by the fast-track lane test`,
    priority: input.priority ?? 'high',
    ...(input.dueBy ? { dueBy: input.dueBy } : { followThroughOptOutReason: 'test fixture with no deadline' }),
    ...(input.tags ? { tags: input.tags } : {}),
    ...(input.context ? { source: { context: input.context } } : {}),
  });
  if (input.status && input.status !== created.status) {
    evolution.updateAction(created.id, { status: input.status });
  }
  if (input.completedAt) {
    // completedAt is stamped by updateAction; the test needs a specific instant.
    const file = actionQueuePath();
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    const row = state.actions.find((a: ActionItem) => a.id === created.id);
    row.completedAt = input.completedAt;
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
  }
  return created;
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evolution-fast-track-'));
  evolution = new EvolutionManager({ stateDir: dir });
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, {
    recursive: true,
    force: true,
    operation: 'tests/unit/evolution-fast-track-lane.test.ts',
  });
});

describe('getFastTrackItems — who is in the lane', () => {
  it('auto-enrolls an overdue action that nobody remembered to tag', () => {
    seed({ title: 'Land the dissent ledger', dueBy: hoursFromNow(-52) });

    const items = evolution.getFastTrackItems();

    expect(items).toHaveLength(1);
    expect(items[0].state).toBe('overdue');
    expect(items[0].marked).toBe(false);
    expect(items[0].hoursOverdue).toBe(52);
    expect(items[0].hoursRemaining).toBeUndefined();
  });

  it('leaves an untagged action alone while its deadline is still ahead', () => {
    seed({ title: 'Ship the rollout registry', dueBy: hoursFromNow(6) });

    expect(evolution.getFastTrackItems()).toHaveLength(0);
  });

  it('surfaces a tagged action before its deadline — the opt-in pre-nag', () => {
    seed({ title: 'Flip the shadow gate', dueBy: hoursFromNow(6), tags: ['fast-track'] });

    const items = evolution.getFastTrackItems();

    expect(items).toHaveLength(1);
    expect(items[0].state).toBe('in-window');
    expect(items[0].marked).toBe(true);
    expect(items[0].hoursRemaining).toBe(6);
    expect(items[0].hoursOverdue).toBeUndefined();
  });

  it('keeps an in_progress overdue action in the lane — started is not resolved', () => {
    seed({ title: 'Half-built migration', dueBy: hoursFromNow(-3), status: 'in_progress' });

    expect(evolution.getFastTrackItems().map(i => i.status)).toEqual(['in_progress']);
  });

  it('drops an action once it is completed or cancelled', () => {
    seed({ title: 'Already done', dueBy: hoursFromNow(-9), status: 'completed' });
    seed({ title: 'Dropped on purpose', dueBy: hoursFromNow(-9), status: 'cancelled' });

    expect(evolution.getFastTrackItems()).toHaveLength(0);
  });

  it('ignores an action with no deadline — that population belongs to the resurfacer', () => {
    seed({ title: 'Undated commitment' });

    expect(evolution.getFastTrackItems()).toHaveLength(0);
  });

  it('skips an unparseable dueBy instead of throwing or reporting NaN hours', () => {
    const created = seed({ title: 'Corrupt deadline', dueBy: hoursFromNow(-5) });
    const file = actionQueuePath();
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    state.actions.find((a: ActionItem) => a.id === created.id).dueBy = 'next Tuesday-ish';
    fs.writeFileSync(file, JSON.stringify(state, null, 2));

    expect(evolution.getFastTrackItems()).toHaveLength(0);
  });

  it('carries the blocking reason from source.context so the nag says why', () => {
    seed({
      title: 'Port the repetition guard',
      dueBy: hoursFromNow(-1),
      context: 'the hook never fires on Bash writes',
    });

    expect(evolution.getFastTrackItems()[0].blocking).toBe('the hook never fires on Bash writes');
  });

  it('lets an ordinary row go 7 days after its deadline, and keeps a tagged or critical one', () => {
    seed({ title: 'untagged, almost 7 days late', dueBy: hoursFromNow(-7 * 24 + 1) });
    seed({ title: 'untagged, just over 7 days late', dueBy: hoursFromNow(-7 * 24 - 1) });
    seed({ title: 'tagged, a month late', dueBy: hoursFromNow(-30 * 24), tags: ['fast-track'] });

    seed({ title: 'critical, 20 days late', dueBy: hoursFromNow(-20 * 24), priority: 'critical' });
    seed({ title: 'critical, still ahead', dueBy: hoursFromNow(5), priority: 'critical' });

    expect(evolution.getFastTrackItems().map(i => i.title)).toEqual([
      'tagged, a month late',
      'critical, 20 days late',
      'untagged, almost 7 days late',
    ]);
  });

  it('cuts a long reason after 200 characters and shows that it is cut', () => {
    seed({ title: 'Long story', dueBy: hoursFromNow(-1), context: 'x'.repeat(5_000) });

    seed({ title: 'Just fits', dueBy: hoursFromNow(-2), context: 'y'.repeat(200) });

    expect(evolution.getFastTrackItems().map(i => i.blocking)).toEqual(['y'.repeat(200), `${'x'.repeat(200)}…`]);
  });

  it('omits blocking rather than inventing one when no context was recorded', () => {
    seed({ title: 'No reason given', dueBy: hoursFromNow(-1) });

    expect(evolution.getFastTrackItems()[0].blocking).toBeUndefined();
  });

  it('leads with the longest-ignored row, then the soonest deadline ahead', () => {
    seed({ title: 'overdue by a little', dueBy: hoursFromNow(-2) });
    seed({ title: 'overdue by a lot', dueBy: hoursFromNow(-150) });
    seed({ title: 'due later', dueBy: hoursFromNow(48), tags: ['fast-track'] });
    seed({ title: 'due soon', dueBy: hoursFromNow(2), tags: ['fast-track'] });

    expect(evolution.getFastTrackItems().map(i => i.title)).toEqual([
      'overdue by a lot',
      'overdue by a little',
      'due soon',
      'due later',
    ]);
  });
});

describe('getSessionBrief — what the hook prints', () => {
  it('prints nothing at all when the lane is empty', () => {
    seed({ title: 'Comfortably ahead', dueBy: hoursFromNow(100) });

    const brief = evolution.getSessionBrief();

    expect(brief.lines).toEqual([]);
    expect(brief.overdueCount).toBe(0);
    expect(brief.inWindowCount).toBe(0);
  });

  it('separates "nothing overdue" from "nothing dated" via datedPendingCount', () => {
    const empty = evolution.getSessionBrief();
    expect(empty.overdueCount).toBe(0);
    expect(empty.datedPendingCount).toBe(0);

    seed({ title: 'Has a deadline, still has time', dueBy: hoursFromNow(100) });

    const populated = evolution.getSessionBrief();
    expect(populated.overdueCount).toBe(0);
    expect(populated.datedPendingCount).toBe(1);
  });

  it('names the overdue count and the id in the rendered lines', () => {
    const created = seed({ title: 'Land the dissent ledger', dueBy: hoursFromNow(-52) });

    const brief = evolution.getSessionBrief();

    expect(brief.lines[0]).toContain('1 OVERDUE');
    expect(brief.lines[1]).toContain(created.id);
    expect(brief.lines[1]).toContain('OVERDUE 52h');
    expect(brief.lines.join('\n')).toContain('comes back next session');
  });

  it('caps the printed rows but keeps the counts whole and says where the rest are', () => {
    for (let i = 0; i < 8; i += 1) {
      seed({ title: `overdue ${i}`, dueBy: hoursFromNow(-10 - i) });
    }

    const brief = evolution.getSessionBrief();

    expect(brief.overdueCount).toBe(8);
    expect(brief.items).toHaveLength(8);
    const rowLines = brief.lines.filter(l => l.startsWith('  [OVERDUE'));
    expect(rowLines).toHaveLength(5);
    expect(brief.lines.join('\n')).toContain('+3 more — GET /evolution/actions/overdue');
  });

  it('carries at most 20 rows while the count stays whole', () => {
    for (let i = 0; i < 25; i += 1) seed({ title: `overdue ${i}`, dueBy: hoursFromNow(-10 - i) });

    const brief = evolution.getSessionBrief();

    expect(brief.overdueCount).toBe(25);
    expect(brief.items).toHaveLength(20);
    expect(brief.lines.join('\n')).toContain('25 OVERDUE');
    expect(brief.lines.join('\n')).toContain('+20 more');
  });

  it('reports no follow-through rate at all before any dated action has completed', () => {
    seed({ title: 'Still open', dueBy: hoursFromNow(-4) });

    const brief = evolution.getSessionBrief();

    expect(brief.onTimeRate).toBeNull();
    expect(brief.lines.join('\n')).not.toContain('follow-through');
  });

  it('counts a deadline met on the dot as met, and a late one as missed', () => {
    const due = hoursFromNow(-48);
    seed({ title: 'done exactly on time', dueBy: due, status: 'completed', completedAt: due });
    seed({ title: 'done late', dueBy: hoursFromNow(-48), status: 'completed', completedAt: hoursFromNow(-2) });
    seed({ title: 'done early', dueBy: hoursFromNow(-48), status: 'completed', completedAt: hoursFromNow(-72) });
    seed({ title: 'still open and overdue', dueBy: hoursFromNow(-6) });

    const brief = evolution.getSessionBrief();

    expect(brief.onTimeRate).toEqual({ met: 2, total: 3, rate: 0.67 });
    expect(brief.lines.join('\n')).toContain('deadline follow-through so far: 2/3 (67%)');
  });

  it('excludes a completed action that never carried a deadline from the rate', () => {
    seed({ title: 'undated and done', status: 'completed' });
    seed({ title: 'open and overdue', dueBy: hoursFromNow(-6) });

    expect(evolution.getSessionBrief().onTimeRate).toBeNull();
  });
});

describe('Agent work list', () => {
  it('keeps the full list but sends ten identifiers with priority and oldest wait first', () => {
    expect(evolution.refreshActionWork).toBeTypeOf('function');
    const now = Date.now();
    const lows = Array.from({ length: 10 }, (_, i) => seed({ title: 'Task ' + i, priority: 'low', dueBy: hoursFromNow(-1) }));
    evolution.refreshActionWork(now);
    const high = seed({ title: 'High', priority: 'high', dueBy: hoursFromNow(-1) });
    const critical = seed({ title: 'Critical', priority: 'critical', dueBy: hoursFromNow(-1) });
    evolution.refreshActionWork(now + 3 * 86400000);
    const letter = evolution.actionWorkLetter(now + 3 * 86400000);
    expect(letter).toContain('(12). Late: 10.');
    expect(letter.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2).split(',')[0]))
      .toEqual([critical.id, high.id, ...lows.slice(0, 8).map(a => a.id)]);
    expect(evolution.actionWork()).toHaveLength(12);
  });

  it('treats an unreadable deadline as undated for important work', () => {
    expect(evolution.refreshActionWork).toBeTypeOf('function');
    const a = seed({ title: 'Old entry', priority: 'high', dueBy: 'next week' });
    evolution.refreshActionWork(Date.parse(a.createdAt) + 15 * 86400000);
    expect(evolution.actionWork()).toMatchObject([{ id: a.id, reason: 'undated' }]);
  });

  const day = 86400000;
  it('keeps overdue work of every priority and only important open work older than fourteen days', () => {
    expect(evolution.refreshActionWork).toBeTypeOf('function');
    const high = seed({ title: 'Repair', priority: 'high' });
    const critical = seed({ title: 'Repair now', priority: 'critical', status: 'in_progress' });
    seed({ title: 'Later', priority: 'medium' });
    seed({ title: 'Optional', priority: 'low' });
    seed({ title: 'Fixed', status: 'completed' });
    seed({ title: 'Dropped', status: 'cancelled' });
    const now = Date.parse(critical.createdAt) + 14 * day;
    const dated = seed({ title: 'Small fix', priority: 'low', dueBy: new Date(now).toISOString() });
    seed({ title: 'Scheduled', priority: 'critical', dueBy: new Date(now + day).toISOString() });
    evolution.refreshActionWork(now);
    expect(evolution.actionWork(now).map(a => a.id)).not.toContain(critical.id);
    expect(evolution.actionWork(now).map(a => a.id)).not.toContain(dated.id);
    expect(evolution.refreshActionWork(now + 1)).toBe(3);
    expect(evolution.actionWork(now + 1).map(a => a.id).sort()).toEqual([high.id, critical.id, dated.id].sort());
  });

  it('keeps the first wait across checks and restarts, marks day three and resets on a new deadline', () => {
    expect(evolution.refreshActionWork).toBeTypeOf('function');
    const a = seed({ title: 'Read the report', dueBy: hoursFromNow(-1) });
    const now = Date.now();
    evolution.refreshActionWork(now);
    evolution.refreshActionWork(now + day);
    const next = new EvolutionManager({ stateDir: dir });
    expect(next.actionWork(now + 3 * day - 1)[0].late).toBe(false);
    expect(next.actionWork(now + 3 * day)[0].late).toBe(true);
    expect(next.updateAction(a.id, { status: 'completed' })).toBe(false);
    expect(next.updateAction(a.id, { status: 'cancelled', resolution: ' ' })).toBe(false);
    next.updateAction(a.id, { dueBy: new Date(now + 4 * day).toISOString() });
    expect(next.actionWork()).toEqual([]);
    next.refreshActionWork(now + 5 * day);
    expect(next.actionWork(now + 5 * day)[0].late).toBe(false);
  });

  it('shows a late task in the brief although a coordinating session is named, and nothing before that', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const now = Date.now();
      const a = seed({ title: 'Read the report', dueBy: new Date(now - 3_600_000).toISOString() });
      evolution.refreshActionWork(now);
      const list = () => evolution.getSessionBrief(true).lines.filter(line => line.startsWith('Agent work list'));
      vi.setSystemTime(now + 3 * day - 1);
      expect(list()).toEqual([]);
      vi.setSystemTime(now + 3 * day);
      expect(list()).toEqual([expect.stringContaining('(1): ' + a.id + ' LATE.')]);
      expect(list()[0]).toContain('Keep this within agent sessions.');
    } finally { vi.useRealTimers(); }
  });
});
