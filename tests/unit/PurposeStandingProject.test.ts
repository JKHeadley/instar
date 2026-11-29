/** Project Momentum S11 standing project (docs/specs/project-momentum-s11-purpose-review.md §9, F9, cases 81, 82). */
import { describe, it, expect } from 'vitest';
import { resolveStandingProject, standingOmission, standingHealthChecks, standingRatingNow, standingProjectExtension, UNSET_STANDING_TITLE } from '../../src/core/PurposeStandingProject.js';
import { zonedInstant, slotIdFor } from '../../src/core/PurposeSchedule.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { PurposePassContext } from '../../src/core/PurposeReviewService.js';
import type { RegistryProject } from '../../src/core/PurposeSchedule.js';

const LA = 'America/Los_Angeles';
const cfg = { dailyAt: '21:00', windowsAt: ['09:00', '13:00', '17:00'], timezone: LA };
const registry: RegistryProject[] = [{ conversationKey: 'telegram:149855', title: '🧭 Project Alignment', lifecycle: 'active', priority: 'normal' }];
const rec = (type: string, body: Record<string, unknown>): MomentumUnionEntry => ({ origin: 'm', data: { recordType: type, writerRole: 'server', conversationKey: 'momentum:purpose', recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm' }, body } });
const slotRec = (kind: 'daily' | 'window', at: number, state = 'complete', extra: Record<string, unknown> = {}) => rec('purpose-slot', { slotId: slotIdFor(kind, at, LA), kind, scheduledAt: at, state, ...extra });
const at = (d: number, hhmm: string) => zonedInstant(2026, 11, d, hhmm, LA);

describe('S11 standing project (§9)', () => {
  it('S11 case 82: Echo\'s key telegram:149855 makes the existing Project Alignment project the standing project; no topic is created', () => {
    const r = resolveStandingProject('telegram:149855', registry);
    expect(r).toEqual({ kind: 'resolved', project: registry[0] });
    expect(standingOmission(r)).toBeNull(); // it gets its own result file like any other project
  });

  it('S11 case 82: a set key that does not resolve registers nothing, fails the health check and raises one Chief of Staff note', async () => {
    const r = resolveStandingProject('telegram:1', registry);
    expect(r).toEqual({ kind: 'unresolved', key: 'telegram:1' });
    expect(standingHealthChecks([], at(29, '12:00'), cfg, r).failures).toContain('the standing project key does not name a registered project');
    const notes: string[] = [];
    const ext = standingProjectExtension({ standingKey: () => 'telegram:1', timezone: () => LA, schedule: () => cfg, cosNote: (reason) => notes.push(reason) });
    const ctx = { epoch: 1, mode: 'observe', now: at(29, '12:00'), entries: [], registry, write: () => ({ outcome: 'emitted' }), ask: async () => ({ kind: 'refused', why: 'error' }) } as unknown as PurposePassContext;
    await ext.onTick!(ctx); await ext.onTick!({ ...ctx, now: ctx.now + 3 * 60_000 });
    expect(notes).toHaveLength(1);
  });

  it('S11 case 81: with the key unset the standing project has no conversation and no result file, and is an omission on the manifest', () => {
    const r = resolveStandingProject(null, registry);
    expect(r).toEqual({ kind: 'unset', synthetic: { conversationKey: null, title: UNSET_STANDING_TITLE } });
    expect(standingOmission(r)).toMatchObject({ omission: 'standing-project' });
  });

  it('S11 case 81: health checks alone give the rating: all passing on-goal, a missed slot stalled, any other failure unconfirmed', () => {
    const now = at(29, '22:30');
    const ran = [slotRec('daily', at(28, '21:00')), slotRec('window', at(29, '09:00')), slotRec('window', at(29, '13:00')), slotRec('window', at(29, '17:00')), slotRec('daily', at(29, '21:00'))];
    // The 21:00 daily is within its grace at 21:30, so 22:30 is past grace and must have run.
    expect(standingRatingNow(null, standingHealthChecks(ran, now, cfg)).rating).toBe('on-goal');
    const missed = ran.filter((r) => (r.data.body as { slotId: string }).slotId !== slotIdFor('daily', at(29, '21:00'), LA));
    expect(standingRatingNow(null, standingHealthChecks(missed, now, cfg)).rating).toBe('stalled');
    const incomplete = [...ran.slice(0, 4), slotRec('daily', at(29, '21:00'), 'complete', { manifest: [{ conversationKey: 'telegram:7', verdictRef: 'x' }] })];
    const h = standingHealthChecks(incomplete, now, cfg);
    expect(h.otherFailure).toMatch(/neither a verdict nor a recorded couldn't-check/);
    expect(standingRatingNow(null, h).rating).toBe('unconfirmed');
  });

  it('a fresh install is never "missing" slots from before it first ran, and a coalesced or skipped slot counts as run', () => {
    expect(standingHealthChecks([], at(29, '22:30'), cfg).missedSlot).toBe(false);
    const skipped = [slotRec('window', at(29, '09:00'), 'skipped'), slotRec('window', at(29, '13:00'), 'coalesced'), slotRec('window', at(29, '17:00')), slotRec('daily', at(29, '21:00'), 'skipped'), slotRec('daily', at(28, '21:00'))];
    expect(standingHealthChecks(skipped, at(29, '22:30'), cfg).missedSlot).toBe(false);
  });
});
