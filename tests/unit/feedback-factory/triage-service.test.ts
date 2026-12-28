import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHarness, decisionRow, setReports, T0, type Harness } from '../../fixtures/feedbackTriageHarness.js';
import { SELF_HEAL_LADDER_MS } from '../../../src/feedback-factory/triage/FeedbackTriageService.js';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
let h: Harness;
afterEach(() => h?.cleanup());

const dispositionFor = (map: Record<string, Record<string, unknown>>) => (packets: Array<{ clusterId: string }>) =>
  packets.map((p) => decisionRow(p.clusterId, map[p.clusterId] ?? {}));

describe('triage authority gate', () => {
  it('does nothing until the operator approves the triage authority', async () => {
    h = await createHarness({ approve: false });
    await h.addItem('a');
    const result = await h.service.tick();
    expect(result.reason).toBe('authority-awaiting-approval');
    expect(h.calls).toHaveLength(0);
    expect(h.service.summary().authority).toBe('awaiting-approval');
  });
});

describe('verified primary account admission', () => {
  const selected = { accountId: 'pool-a', configHome: '/verified/a', credentialVersion: 'v1',
    loginAccountId: 'login-a', limitFamily: 'codex' as const, usedPercent: 10, acquiredAt: T0 };

  it('gives the pace tuner the selected account quota, not the ambient login quota', async () => {
    let chosen = 1;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async (mode) => {
        expect(mode).toBe('on');
        return { state: 'eligible', account: { ...selected, usedPercent: chosen } };
      }, revalidate: () => true } });
    h.quota.value = 97;
    expect(await h.service.quotaStatus()).toEqual({ usedPercent: 1, pauseThreshold: 95 });
    h.quota.value = 10;
    chosen = 70;
    expect(await h.service.quotaStatus()).toEqual({ usedPercent: 70, pauseThreshold: 95 });
  });

  it('a restart that moved the live owner epoch past the saved one does not stop sorting', async () => {
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }), revalidate: () => true } });
    await h.addItem('after-restart');
    h.ownerEpoch.value = 2;
    const result = await h.service.tick();
    expect(result.reason).not.toBe('call-cap-reached');
    expect(result.calls).toBe(1);
    expect(result.decided).toBe(1);
    expect(h.drain.ownerAuthorityEpoch()).toBe(2);
  });

  it('losing the lease during a tick is reported as losing ownership', async () => {
    let checks = 0;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }),
        revalidate: () => { if (++checks === 1) h.ownerEpoch.value = 2; return true; } } });
    await h.addItem('moved');
    const result = await h.service.tick();
    expect(result.reason).toBe('owner-lost');
    expect(result.calls).toBe(0);
  });

  it('a refusal below every limit is not reported as the daily call limit', async () => {
    let checks = 0;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }),
        revalidate: () => ++checks === 1 } });
    await h.addItem('refused');
    const result = await h.service.tick();
    expect(result.reason).toBe('authority-admission-refused');
    expect(result.calls).toBe(0);
  });

  it('a primary call refused at the real daily limit keeps the call-limit reason', async () => {
    h = await createHarness({ config: { accountSelectionMode: 'on', maxCallsPerDay: 1, maxBatchChars: 4_000 },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }), revalidate: () => true } });
    for (const id of ['a', 'b', 'c']) await h.addItem(id, { description: 'x'.repeat(1_100) });
    const result = await h.service.tick();
    expect(h.calls).toHaveLength(1);
    expect(result.reason).toBe('call-cap-reached');
  });

  it('refuses pace margin when the selected account is stale or unreadable', async () => {
    let valid = false;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }),
        revalidate: () => valid } });
    expect(await h.service.quotaStatus()).toEqual({ usedPercent: null, pauseThreshold: 95 });
    valid = true;
    expect(await h.service.quotaStatus()).toEqual({ usedPercent: 10, pauseThreshold: 95 });
  });

  it('rechecks the pace margin inside the accepted tick before spending a model call', async () => {
    let chosen = 20;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: { ...selected, usedPercent: chosen } }),
        revalidate: () => true } });
    await h.addItem('pace-margin');
    expect(await h.service.quotaStatus()).toEqual({ usedPercent: 20, pauseThreshold: 95 });
    chosen = 70;
    expect(await h.service.tick(65)).toMatchObject({ reason: 'quota-margin-lost', calls: 0, decided: 0 });
    expect(h.calls).toHaveLength(0);
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(0);
  });

  it('selects and launches a charged call through the transactional token', async () => {
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }), revalidate: () => true } });
    await h.addItem('a');
    const result = await h.service.tick();
    expect(result).toMatchObject({ result: 'succeeded', decided: 1, calls: 1 });
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(1);
    expect(h.drain.sharedDatabase().prepare('SELECT state FROM triage_call_reservations').get()).toEqual({ state: 'completed' });
  });

  it('lets a fresh item use verified-account admission after the retry allowance is exhausted', async () => {
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }), revalidate: () => true } });
    const old = await h.addItem('old');
    h.decide.fn = dispositionFor({ old: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    h.store.requeue(1, old, 'evidence-truncated', { truncatedRetry: true });
    h.store.reserveSubcap(1, 'retriage', 50, 50);
    const fresh = await h.addItem('fresh');
    h.decide.fn = dispositionFor({ fresh: { disposition: 'work', reason: 'actionable' } });
    h.now.value += 31_000;
    const result = await h.service.tick();
    expect(result).toMatchObject({ decided: 1, calls: 1 });
    expect(h.store.get(old)!.state).toBe('queued');
    expect(h.store.get(fresh)!.state).toBe('work');
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(2);
  });

  it('marks a credential changed after launch as execution identity unverified without refunding spend', async () => {
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }),
        revalidate: () => true, verifyExecutionIdentity: () => false } });
    await h.addItem('changed-after-launch');
    expect(await h.service.tick()).toMatchObject({ result: 'succeeded', calls: 1 });
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(1);
    const audit = h.drain.sharedDatabase().prepare("SELECT reason FROM drain_audit WHERE kind='triage-call' AND to_state='completed'")
      .get() as { reason: string };
    expect(JSON.parse(audit.reason)).toMatchObject({ outcome: 'execution-identity-unverified',
      ownerHost: 'm1', ownerEpoch: 1, attemptId: expect.any(String), reservationId: expect.any(String) });
  });

  it('keeps off-mode primary calls behind live admission and pauses when that read is unavailable', async () => {
    h = await createHarness({ config: { accountSelectionMode: 'off' },
      primaryAccountAdmission: { select: async (mode) => {
        expect(mode).toBe('off');
        return { state: 'unreadable' };
      }, revalidate: () => true } });
    await h.addItem('a');
    expect(await h.service.tick()).toMatchObject({ reason: 'quota-unreadable-pause', calls: 0, decided: 0 });
    expect(h.calls).toHaveLength(0);
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(0);
  });

  it('observe mode uses its serving account and records a separate shadow choice', async () => {
    const modes: string[] = [];
    h = await createHarness({ config: { accountSelectionMode: 'observe' },
      primaryAccountAdmission: { select: async (mode) => { modes.push(mode); return { state: 'eligible', account: selected }; },
        revalidate: () => true,
        observe: async () => ({ state: 'eligible', account: { ...selected, accountId: 'shadow-b' } }) } });
    await h.addItem('a');
    expect(await h.service.tick()).toMatchObject({ result: 'succeeded', calls: 1, decided: 1 });
    expect(modes).toEqual(['observe']);
    expect(h.drain.sharedDatabase().prepare('SELECT account_id FROM triage_call_reservations').get())
      .toEqual({ account_id: 'pool-a' });
    expect(fs.readFileSync(h.audit.path(), 'utf8')).toContain('shadow-b');
  });

  it('a saturated retry pauses without marking the first failed answer unusable', async () => {
    let selections = 0;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ++selections === 1
        ? { state: 'eligible', account: selected } : { state: 'saturated' }, revalidate: () => true } });
    await h.addItem('a');
    h.decide.fn = () => { throw new Error('first model failure'); };
    const result = await h.service.tick();
    expect(result).toMatchObject({ reason: 'quota-pause', decided: 0, calls: 1 });
    expect(h.calls).toHaveLength(1);
    expect(h.store.meta('consecutive_unusable')).toBe('0');
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(1);
  });

  it('a credential change at the launch barrier refunds the unstarted reservation', async () => {
    let validations = 0;
    h = await createHarness({ config: { accountSelectionMode: 'on' },
      primaryAccountAdmission: { select: async () => ({ state: 'eligible', account: selected }),
        revalidate: () => ++validations <= 2 } });
    await h.addItem('a');
    const result = await h.service.tick();
    expect(result).toMatchObject({ reason: 'triage-launch-refused', calls: 0, decided: 0 });
    expect(h.calls).toHaveLength(0);
    expect(h.drain.authorityCallsToday(h.service.authority()!)).toBe(0);
    expect(h.drain.sharedDatabase().prepare('SELECT state FROM triage_call_reservations').get()).toEqual({ state: 'released' });
  });
});

describe('disposition → Initiative mapping', () => {
  it('work: Initiative stays active and class-review is done; it enters the ranked queue', async () => {
    h = await createHarness();
    const id = await h.addItem('a', { reports: 3 });
    const result = await h.service.tick();
    expect(result).toMatchObject({ result: 'succeeded', decided: 1 });
    const initiative = h.tracker.get(id)!;
    expect(initiative.status).toBe('active');
    expect(initiative.phases.find((p) => p.id === 'class-review')!.status).toBe('done');
    expect(initiative.phases.find((p) => p.id === 'spec')!.status).toBe('pending');
    expect(h.service.queue()).toMatchObject([{ initiativeId: id, executionState: 'queued', severity: 'medium' }]);
    expect(h.store.get(id)).toMatchObject({ state: 'work', ruleDefault: 'work', boundReportCount: 3 });
  });

  it.each(['completed', 'archived', 'abandoned'] as const)('work whose Initiative is %s leaves the queue and its count; reopened, it is back', async (status) => {
    h = await createHarness();
    const done = await h.addItem('done', { reports: 3 });
    const open = await h.addItem('open', { reports: 2 });
    await h.service.tick();
    const seen = () => ({ ids: h.service.queue().map((i) => i.initiativeId).sort(), ranks: h.service.queue().map((i) => i.rank), depth: h.service.summary().queueDepth, work: (h.service.summary().counts as Record<string, number>).work, closed: h.service.summary().closedWork });
    const both = { ids: [done, open].sort(), ranks: [1, 2], depth: 2, work: 2, closed: 0 };
    expect(seen()).toEqual(both);
    const row = h.store.get(done);
    await h.tracker.update(done, { status });
    expect(seen()).toEqual({ ids: [open], ranks: [1], depth: 1, work: 1, closed: 1 });
    expect(h.store.get(done)).toEqual(row);
    // The next run notes the closing and leaves the row alone.
    h.now.value += HOUR;
    await h.service.tick();
    expect(h.service.queue().map((i) => i.initiativeId)).toEqual([open]);
    await h.tracker.update(done, { status: 'active' });
    expect(seen()).toEqual(both);
  });

  it('a report that came before the closing does not keep finished work; one that came after brings it back', async () => {
    h = await createHarness();
    const id = await h.addItem('a', { reports: 1 });
    await h.service.tick();
    const reportAt = (at: number) => {
      h.reports.get('a')!.push({ feedbackId: `fb-at-${at}`, title: 'Problem a', description: 'again', type: 'bug', receivedAt: new Date(at).toISOString(), clusterId: 'a' });
      h.clusters.set('a', { ...h.clusters.get('a')!, reportCount: h.reports.get('a')!.length });
    };
    const ids = () => h.service.queue().map((i) => i.initiativeId);
    h.now.value += HOUR;
    reportAt(h.now.value);
    h.now.value += HOUR;
    await h.tracker.update(id, { status: 'completed' });
    expect(ids()).toEqual([id]); // the closing is not noted yet, and the count has grown since the sorting
    await h.service.tick();
    expect(h.store.get(id)!.operatorOverride).toMatch(/^operator changed status active -> completed, closed at \S+$/);
    expect(ids()).toEqual([]);
    h.now.value += HOUR;
    reportAt(h.now.value);
    expect(ids()).toEqual([id]);
    expect(h.service.summary()).toMatchObject({ queueDepth: 1, closedWork: 0 });
  });

  it('a report between the closing and its note keeps the item, also when the Initiative or the row is changed later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); // the Initiative writes the real time; here both clocks go together
    try {
      h = await createHarness();
      const later = () => { h.now.value += HOUR; vi.setSystemTime(h.now.value); };
      vi.setSystemTime(h.now.value);
      const id = await h.addItem('a', { reports: 1 });
      const quiet = await h.addItem('b', { reports: 1 });
      await h.service.tick();
      later();
      await h.tracker.update(id, { status: 'abandoned' });
      await h.tracker.update(quiet, { status: 'abandoned' });
      const closedAt = new Date(h.now.value).toISOString();
      later();
      h.reports.get('a')!.push({ feedbackId: 'fb-between', title: 'Problem a', description: 'again', type: 'bug', receivedAt: new Date(h.now.value).toISOString(), clusterId: 'a' });
      h.clusters.set('a', { ...h.clusters.get('a')!, reportCount: h.reports.get('a')!.length });
      const ids = () => h.service.queue().map((i) => i.initiativeId);
      expect(ids()).toEqual([id]);
      later();
      await h.service.tick();
      expect(h.store.get(id)!.operatorOverride).toBe(`operator changed status active -> abandoned, closed at ${closedAt}`);
      expect(ids()).toEqual([id]);
      later();
      await h.tracker.update(id, { prNumber: 12 });
      h.drain.sharedDatabase().prepare('UPDATE triage SET updated_at=? WHERE initiative_id=?').run(h.now.value, id);
      expect(ids()).toEqual([id]);
      expect(h.service.summary()).toMatchObject({ queueDepth: 1, closedWork: 1 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a closing without a new report counts as finished before a run has noted it; unknown reports keep the item', async () => {
    h = await createHarness();
    const id = await h.addItem('a', { reports: 2 });
    await h.service.tick();
    await h.tracker.update(id, { status: 'archived' });
    expect(h.service.queue()).toEqual([]);
    const cluster = h.clusters.get('a')!;
    h.clusters.delete('a');
    expect(h.service.queue()).toHaveLength(1);
    h.clusters.set('a', cluster);
    h.now.value += HOUR;
    await h.service.tick();
    expect(h.service.queue()).toEqual([]);
    h.reports.delete('a');
    expect(h.service.queue()).toHaveLength(1);
  });

  it('a row whose Initiative is missing or cannot be read stays counted', async () => {
    h = await createHarness();
    const id = await h.addItem('a');
    await h.service.tick();
    const list = vi.spyOn(h.tracker, 'list').mockReturnValue([]);
    expect(h.service.queue()).toMatchObject([{ initiativeId: id, title: null }]);
    expect(h.service.summary()).toMatchObject({ queueDepth: 1, closedWork: 0 });
    list.mockImplementation(() => { throw new Error('unreadable'); });
    expect(h.service.summary()).toMatchObject({ queueDepth: 1, closedWork: 0 });
    expect(() => h.service.queue()).toThrow('unreadable');
    list.mockRestore();
  });

  it('hold → paused with a 14-day review; ignore (shadowed) → paused hold ignore-shadow', async () => {
    h = await createHarness();
    const held = await h.addItem('h');
    const ignored = await h.addItem('i');
    h.decide.fn = dispositionFor({ h: { disposition: 'hold', reason: 'needs-evidence' }, i: { disposition: 'ignore', reason: 'low-value', severity: 'low' } });
    await h.service.tick();
    expect(h.tracker.get(held)!.status).toBe('paused');
    expect(h.store.get(held)).toMatchObject({ state: 'hold', reason: 'needs-evidence', nextReviewAt: T0 + 14 * DAY });
    expect(h.tracker.get(ignored)!.status).toBe('paused');
    expect(h.store.get(ignored)).toMatchObject({ state: 'hold', reason: 'ignore-shadow', wouldIgnoreReason: 'low-value' });
  });

  it('ignore once live (PIN record) → ignored with no timer, Initiative paused (never archived/abandoned)', async () => {
    h = await createHarness();
    h.service.setIgnoreLive(true, 'dashboard-pin:test');
    const id = await h.addItem('i');
    h.decide.fn = dispositionFor({ i: { disposition: 'ignore', reason: 'out-of-scope', severity: 'low' } });
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'ignored', reason: 'out-of-scope', nextReviewAt: null });
    expect(h.tracker.get(id)!.status).toBe('paused');
  });

  it('an explicit config ignoreLive:false is a kill switch over the PIN record', async () => {
    h = await createHarness({ config: { ignoreLive: false } });
    h.service.setIgnoreLive(true, 'dashboard-pin:test');
    expect(h.service.ignoreLive()).toBe(false);
  });

  it('a low-confidence answer is held needs-evidence', async () => {
    h = await createHarness();
    const id = await h.addItem('a');
    h.decide.fn = dispositionFor({ a: { confidence: 0.5 } });
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'needs-evidence' });
  });
});

describe('never-ignore second opinion (floor 3)', () => {
  it('a critical ignore with the other family agreeing is applied as ignore (shadowed while not live)', async () => {
    h = await createHarness();
    const id = await h.addItem('c', { reports: 2 });
    h.decide.fn = dispositionFor({ c: { disposition: 'ignore', reason: 'not-a-defect', severity: 'critical' } });
    await h.service.tick();
    expect(h.secondCalls).toBe(1);
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'ignore-shadow' });
    expect(h.store.get(id)!.floors).toContain('f3-second-opinion-agrees');
  });
  it('disagreement → hold needs-review', async () => {
    h = await createHarness();
    h.second.verdict = false;
    const id = await h.addItem('c', { reports: 2 });
    h.decide.fn = dispositionFor({ c: { disposition: 'ignore', reason: 'not-a-defect', severity: 'high' } });
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'needs-review' });
  });
  it('a second opinion from the SAME family as the triage authority does not count', async () => {
    h = await createHarness();
    h.second.framework = 'codex-cli';
    const id = await h.addItem('c', { reports: 2, description: 'possible data loss on restart' });
    h.decide.fn = dispositionFor({ c: { disposition: 'ignore', reason: 'low-value', severity: 'low' } });
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'needs-review' });
  });
  it('no second family available → hold needs-review', async () => {
    h = await createHarness();
    h.second.available = false;
    const id = await h.addItem('c');
    h.decide.fn = dispositionFor({ c: { disposition: 'ignore', reason: 'low-value', severity: 'high' } });
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'needs-review' });
    expect(h.store.get(id)!.floors).toContain('f3-no-second-family');
  });
});

describe('duplicates feed their target', () => {
  it('a duplicate of an earlier-decided work item adds its reports to the target effective recurrence', async () => {
    h = await createHarness();
    h.service.setIgnoreLive(true, 'dashboard-pin:test');
    await h.addItem('canon', { reports: 2, title: 'scheduler crashes on resume after sleep' });
    await h.service.tick();
    const dup = await h.addItem('dup', { reports: 3, title: 'scheduler crashes on resume after sleep again' });
    h.now.value += 31_000;
    h.decide.fn = dispositionFor({ dup: { disposition: 'ignore', reason: 'duplicate', duplicateOf: 'canon', severity: 'low' } });
    await h.service.tick();
    expect(h.store.get(dup)).toMatchObject({ state: 'ignored', reason: 'duplicate', duplicateOf: 'canon' });
    expect(h.service.queue()[0]).toMatchObject({ clusterId: 'canon', effectiveRecurrence: 5 });
  });
  it('a duplicate naming an item in the same batch (or a chain) is held', async () => {
    h = await createHarness();
    await h.addItem('x', { title: 'login page broken' });
    const y = await h.addItem('y', { title: 'login page broken badly' });
    h.decide.fn = dispositionFor({ y: { disposition: 'ignore', reason: 'duplicate', duplicateOf: 'x', severity: 'low' } });
    await h.service.tick();
    expect(h.store.get(y)).toMatchObject({ state: 'hold', reason: 'duplicate-unverified' });
  });
});

describe('stale-write guard (floor 9) and re-queue throttle (floor 10)', () => {
  it('a hold whose cluster gained reports during the call is not applied and is re-triaged next tick (throttle-exempt)', async () => {
    h = await createHarness();
    const id = await h.addItem('s');
    h.decide.fn = (packets) => { setReports(h, 's', 2); return packets.map((p) => decisionRow(p.clusterId, { disposition: 'hold', reason: 'needs-evidence' })); };
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'queued', requeueReason: 'stale-write', requeueExempt: true });
    h.decide.fn = dispositionFor({});
    h.now.value += 31_000;
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'work', boundReportCount: 2 });
  });
  it('a work decision is applied even when the count changed', async () => {
    h = await createHarness();
    const id = await h.addItem('s');
    h.decide.fn = (packets) => { setReports(h, 's', 4); return packets.map((p) => decisionRow(p.clusterId)); };
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('work');
  });
  it('new reports bring a hold back, at most once per 24 hours', async () => {
    h = await createHarness();
    const id = await h.addItem('r');
    h.decide.fn = dispositionFor({ r: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    setReports(h, 'r', 2);
    h.now.value += 31_000;
    await h.service.tick();
    expect(h.store.get(id)).toMatchObject({ state: 'hold', boundReportCount: 2, holdCount: 2 });
    setReports(h, 'r', 3);
    h.now.value += HOUR;
    const calls = h.calls.length;
    await h.service.tick();
    expect(h.calls.length).toBe(calls);
    expect(h.store.get(id)!.boundReportCount).toBe(2);
    h.now.value += DAY;
    await h.service.tick();
    expect(h.store.get(id)!.boundReportCount).toBe(3);
  });
  it('a hold comes back when its review timer passes', async () => {
    h = await createHarness();
    const id = await h.addItem('t');
    h.decide.fn = dispositionFor({ t: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    h.decide.fn = dispositionFor({});
    h.now.value += 13 * DAY;
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('hold');
    h.now.value += 2 * DAY;
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('work');
    expect(h.tracker.get(id)!.status).toBe('active');
  });
  it('re-triage calls are capped by their own sub-cap', async () => {
    h = await createHarness();
    const id = await h.addItem('q');
    h.decide.fn = dispositionFor({ q: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    h.store.reserveSubcap(1, 'retriage', 50, 50);
    setReports(h, 'q', 2);
    h.now.value += 31_000;
    const result = await h.service.tick();
    expect(result.reason).toBe('call-cap-reached');
    expect(h.store.get(id)!.state).toBe('queued');
  });
  it('an exhausted re-triage sub-cap does not starve a fresh item behind a truncated retry', async () => {
    h = await createHarness();
    const old = await h.addItem('old');
    h.decide.fn = dispositionFor({ old: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    h.store.requeue(1, old, 'evidence-truncated', { truncatedRetry: true });
    h.store.reserveSubcap(1, 'retriage', 50, 50);
    const fresh = await h.addItem('fresh');
    h.decide.fn = dispositionFor({ fresh: { disposition: 'work', reason: 'actionable' } });
    h.now.value += 31_000;
    const result = await h.service.tick();
    expect(result.decided).toBe(1);
    expect(h.store.get(old)!.state).toBe('queued');
    expect(h.store.get(fresh)!.state).toBe('work');
  });
  it('a spent retry allowance with fresh reports decided is not reported as the call limit', async () => {
    h = await createHarness();
    const old = await h.addItem('old');
    h.decide.fn = dispositionFor({ old: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    h.store.requeue(1, old, 'evidence-truncated', { truncatedRetry: true });
    h.store.reserveSubcap(1, 'retriage', 50, 50);
    await h.addItem('fresh');
    h.decide.fn = dispositionFor({ fresh: { disposition: 'work', reason: 'actionable' } });
    h.now.value += 31_000;
    const result = await h.service.tick();
    expect(result.decided).toBe(1);
    expect(result.reason).toBeUndefined();
    expect(result.result).toBe('succeeded');
  });
  it('a spent retry allowance with nothing else decided keeps the call-limit reason', async () => {
    h = await createHarness();
    const old = await h.addItem('old');
    h.decide.fn = dispositionFor({ old: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    h.store.requeue(1, old, 'evidence-truncated', { truncatedRetry: true });
    h.store.reserveSubcap(1, 'retriage', 50, 50);
    h.now.value += 31_000;
    const callsBefore = h.calls.length;
    const result = await h.service.tick();
    expect(result.decided).toBe(0);
    expect(h.calls).toHaveLength(callsBefore);
    expect(result.reason).toBe('call-cap-reached');
    expect(h.store.get(old)!.state).toBe('queued');
  });
});

describe('operator changes win', () => {
  it('an operator reactivating a paused item is recorded as an override and re-triaged with it', async () => {
    h = await createHarness();
    const id = await h.addItem('o');
    h.decide.fn = dispositionFor({ o: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    await h.tracker.update(id, { status: 'active' });
    h.now.value += 31_000;
    h.decide.fn = dispositionFor({});
    await h.service.tick();
    expect(h.store.get(id)!.operatorOverride).toContain('paused -> active');
    expect(h.calls.at(-1)).toContain('operator changed status');
    expect(h.store.get(id)!.state).toBe('work');
  });
});

describe('spend and pauses', () => {
  it('pauses while the serving account is at ≥95% or unreadable', async () => {
    h = await createHarness();
    await h.addItem('a');
    h.quota.value = 95;
    expect((await h.service.tick()).reason).toBe('quota-pause');
    h.quota.value = null;
    h.now.value += 31_000;
    expect((await h.service.tick()).reason).toBe('quota-unreadable-pause');
    expect(h.calls).toHaveLength(0);
  });
  it('a quota pause past six hours with items waiting raises one attention item per pause, and none before', async () => {
    h = await createHarness();
    await h.addItem('a');
    h.quota.value = null; // an unreadable reading: the case that can pause triage forever
    await h.service.tick();
    h.now.value += 5 * 3_600_000;
    await h.service.tick();
    expect(h.attention.filter((a) => a.sourceContext === 'feedback-triage:quota-paused')).toHaveLength(0);
    h.now.value += 2 * 3_600_000;
    await h.service.tick();
    h.now.value += 31_000;
    await h.service.tick();
    const first = h.attention.filter((a) => a.sourceContext === 'feedback-triage:quota-paused');
    expect(new Set(first.map((a) => a.id)).size).toBe(1); // same pause, same id (the store dedupes by id)
    expect(first[0].summary).toContain('could not be read');
    expect(first[0].summary).toContain('Nothing needs your approval');
    // The pause ends, then a new one starts: a new episode gets its own id.
    h.quota.value = 10; h.now.value += 31_000; await h.service.tick();
    await h.addItem('b');
    h.quota.value = 96; h.now.value += 31_000; await h.service.tick();
    h.now.value += 7 * 3_600_000; await h.service.tick();
    const ids = new Set(h.attention.filter((a) => a.sourceContext === 'feedback-triage:quota-paused').map((a) => a.id));
    expect(ids.size).toBe(2);
    expect(h.attention.at(-1)!.summary).toContain('96%');
  });
  it('a long quota pause with nothing waiting raises nothing', async () => {
    h = await createHarness();
    h.quota.value = 96;
    await h.service.tick();
    h.now.value += 7 * 3_600_000;
    await h.service.tick();
    expect(h.attention.filter((a) => a.sourceContext === 'feedback-triage:quota-paused')).toHaveLength(0);
  });
  it('stops at maxCallsPerDay', async () => {
    h = await createHarness({ config: { maxCallsPerDay: 1, maxBatchChars: 4_000 } });
    for (const id of ['a', 'b', 'c']) await h.addItem(id, { description: 'x'.repeat(1_100) });
    const result = await h.service.tick();
    expect(h.calls).toHaveLength(1);
    expect(result.reason).toBe('call-cap-reached');
  });
});

describe('self-heal before notify (§6)', () => {
  it('three unusable batches start self-healing at once (status + one degradation row, no push), then re-probe at 30m, 1h, 4h, then one Attention item', async () => {
    h = await createHarness();
    await h.addItem('a');
    h.decide.fn = () => 'not json';
    for (let i = 0; i < 3; i++) { await h.service.tick(); h.now.value += 31_000; }
    expect(h.service.summary().authority).toBe('self-healing');
    expect(h.degradations).toEqual(['feedback-triage:authority-unusable']);
    expect(h.attention).toHaveLength(0);
    expect(h.calls).toHaveLength(6); // each batch retried once
    const calls = h.calls.length;
    await h.service.tick();
    expect(h.calls.length).toBe(calls);
    h.now.value += SELF_HEAL_LADDER_MS[0];
    await h.service.tick();
    expect(h.calls.length).toBe(calls + 1);
    h.now.value += SELF_HEAL_LADDER_MS[1];
    await h.service.tick();
    h.now.value += SELF_HEAL_LADDER_MS[2];
    await h.service.tick();
    expect(h.service.summary().authority).toBe('exhausted');
    expect(h.attention).toHaveLength(1);
    expect(h.attention[0].sourceContext).toBe('feedback-triage:authority-unusable');
  });
  it('a successful canary resumes triage silently', async () => {
    h = await createHarness();
    const id = await h.addItem('a');
    h.decide.fn = () => 'not json';
    for (let i = 0; i < 3; i++) { await h.service.tick(); h.now.value += 31_000; }
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId));
    h.now.value += SELF_HEAL_LADDER_MS[0];
    await h.service.tick();
    expect(h.service.summary().authority).toBe('active');
    expect(h.store.get(id)!.state).toBe('work');
    expect(h.attention).toHaveLength(0);
  });
  it('a different model answering is not recoverable: demoted and one Attention item at once', async () => {
    h = await createHarness();
    await h.addItem('a');
    h.model.model = 'some-other-model';
    const result = await h.service.tick();
    expect(result.reason).toBe('authority-mismatch');
    expect(h.attention).toHaveLength(1);
    expect(h.attention[0].sourceContext).toBe('feedback-triage:authority-mismatch');
    expect(h.service.summary().authority).toBe('paused');
  });
});

describe('ignore-rate brake', () => {
  it('engages over the fixed 95% threshold before a baseline exists, holding new ignores', async () => {
    h = await createHarness({ config: { maxBatchChars: 200_000 } });
    h.service.setIgnoreLive(true, 'dashboard-pin:test');
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) ids.push(await h.addItem(`n${i}`));
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'low-value', severity: 'low' }));
    await h.service.tick();
    const late = await h.addItem('late');
    h.now.value += 31_000;
    await h.service.tick();
    expect(h.store.get(late)).toMatchObject({ state: 'hold', reason: 'ignore-rate-brake' });
    expect(h.degradations).toContain('feedback-triage:ignore-rate');
  });
});

describe('audit and packets', () => {
  it('the audit log carries ids, dispositions and floors but never report text; no copy of what the model read is kept', async () => {
    h = await createHarness();
    const id = await h.addItem('a', { description: 'SECRET-REPORT-BODY-TEXT unique words here' });
    const old = path.join(h.dir, 'store', 'triage-packets', `pkt-${'a'.repeat(24)}.json`); // a copy an older version left: it stays
    fs.mkdirSync(path.dirname(old), { recursive: true });
    fs.writeFileSync(old, '{}');
    fs.utimesSync(old, 0, 0);
    await h.service.tick();
    const log = fs.readFileSync(path.join(h.dir, 'logs', 'feedback-triage.jsonl'), 'utf8');
    expect(log).toContain(id);
    expect(log).not.toContain('SECRET-REPORT-BODY-TEXT');
    expect(h.calls.join('\n')).toContain('SECRET-REPORT-BODY-TEXT');
    expect(fs.readdirSync(path.dirname(old))).toEqual([path.basename(old)]);
  });
});

describe('ignoreLiveRecommended (§7)', () => {
  it('turns true at ≥30 medium-or-strong graded shadow ignores with ≤10% wrong, never from weak grades', async () => {
    h = await createHarness({ config: { maxBatchChars: 200_000 } });
    for (let i = 0; i < 31; i++) await h.addItem(`s${i}`);
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'low-value', severity: 'low' }));
    await h.service.tick();
    const decisions = h.store.decisionsSince(0);
    expect(decisions.length).toBeGreaterThanOrEqual(30);
    decisions.forEach((d, i) => h.store.recordGrade(1, { decisionSequence: d.sequence, rule: 'quiet-30d', grade: 'right', strength: 'weak', disposition: d.disposition, shadow: true }));
    expect(h.service.ignoreLiveEvidence().recommended).toBe(false);
    decisions.slice(0, 30).forEach((d, i) => h.store.recordGrade(1, { decisionSequence: d.sequence, rule: 'cross-family-sample', grade: i < 3 ? 'wrong' : 'right', strength: 'medium', disposition: d.disposition, shadow: true }));
    expect(h.service.ignoreLiveEvidence()).toMatchObject({ graded: 30, wrong: 3, recommended: true });
    expect(h.service.summary().ignoreLiveRecommended).toBe(true);
  });
});

describe('action list (§5)', () => {
  it('records an action list without notified stamps and may surface it on a later day', async () => {
    h = await createHarness({ approve: false, config: { actionTopicId: 4242 } });
    const send = vi.fn().mockResolvedValue({ delivered: false, recorded: true, quietId: 'triage-q' });
    (h.service as any).opts.sendToTopic = send;
    expect(await h.service.sendActionList()).toMatchObject({ sent: false, recorded: true });
    expect(h.store.meta('action_list:last_day')).toBeNull();
    await h.service.sendActionList(); expect(send).toHaveBeenCalledOnce();
    h.now.value += DAY; expect(await h.service.sendActionList()).toMatchObject({ sent: false, recorded: true }); expect(send).toHaveBeenCalledTimes(2);
  });

  it('lists the authority approval once, never in the quiet window, at most once a day', async () => {
    h = await createHarness({ approve: false });
    h.now.value = Date.UTC(2026, 9, 7, 9, 0); // 02:00 Los Angeles
    expect(await h.service.sendActionList()).toMatchObject({ sent: false, reason: 'quiet-window' });
    h.now.value = T0; // 09:00 Los Angeles
    const first = await h.service.sendActionList();
    expect(first.sent).toBe(true);
    expect(h.attention[0].description).toContain('Approve the feedback sorting model');
    expect(await h.service.sendActionList()).toMatchObject({ sent: false, reason: 'already-sent-today' });
    h.now.value += DAY;
    expect(await h.service.sendActionList()).toMatchObject({ sent: false, reason: 'nothing-new' });
  });
  it('waits, unstamped, while the dashboard link would not open on a phone (tunnel starting), then sends once it can', async () => {
    h = await createHarness({ approve: false });
    let link: string | null = null;
    (h.service as any).opts.dashboardLink = () => link;
    expect(await h.service.sendActionList()).toMatchObject({ sent: false, reason: 'public-link-pending' });
    expect(h.service.composeActionList()).toBeNull();
    expect(h.attention).toHaveLength(0);
    expect(h.store.meta('action_list:last_day')).toBeNull();
    link = 'https://agent.example/dashboard?tab=feedback-drain';
    const sent = await h.service.sendActionList();
    expect(sent.sent).toBe(true);
    expect(h.attention[0].description).toContain('https://agent.example/dashboard?tab=feedback-drain');
  });
  it('carries serious needs-review holds once each, at most 10 plus a count line, to the configured topic', async () => {
    h = await createHarness({ config: { actionTopicId: 4242, maxBatchChars: 200_000 } });
    h.second.verdict = false;
    for (let i = 0; i < 12; i++) await h.addItem(`v${i}`, { reports: 2 });
    await h.addItem('quiet', { reports: 1 });
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'not-a-defect', severity: p.clusterId === 'quiet' ? 'medium' : 'high' }));
    // 'quiet' is a medium, one-report needs-review only if a keyword fires; give it one.
    h.reports.get('quiet')![0].description = 'possible leak';
    await h.service.tick();
    const result = await h.service.sendActionList();
    expect(result.sent).toBe(true);
    expect(h.sent).toHaveLength(1);
    const lines = h.sent[0].text.split('\n').filter((l) => l.startsWith('• '));
    expect(lines.filter((l) => l.includes('Held for review'))).toHaveLength(10);
    expect(h.sent[0].text).toContain('…and 2 more');
    expect(h.sent[0].text).toContain('1 other item(s) are held for review');
    expect(h.sent[0].text).toContain('https://agent.example/dashboard?tab=feedback-drain');
    h.now.value += DAY;
    await h.service.sendActionList();
    const second = h.sent[1]?.text ?? '';
    expect(second.split('\n').filter((l) => l.includes('Held for review'))).toHaveLength(2);
  });
});

describe('grading (triage-side record)', () => {
  it('a later work decision after new reports grades the earlier hold `superseded`, not wrong', async () => {
    h = await createHarness();
    const id = await h.addItem('g');
    h.decide.fn = dispositionFor({ g: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    setReports(h, 'g', 3);
    h.decide.fn = dispositionFor({});
    h.now.value += 31_000;
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('work');
    expect(h.store.gradeCounts()).toEqual([expect.objectContaining({ grade: 'superseded', strength: 'weak', n: 1 })]);
  });
  it('after 30 quiet days a hold is graded right (weak); the weekly sample re-judges shadow ignores cross-family (medium)', async () => {
    h = await createHarness();
    await h.addItem('w1');
    await h.addItem('w2');
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'low-value', severity: 'low' }));
    // The first tick runs the weekly sample before any decision exists; the next one is a week later.
    await h.service.tick();
    h.second.verdict = false;
    h.now.value += 7 * DAY + 1;
    await h.service.tick();
    const medium = h.store.gradeCounts().filter((g) => g.strength === 'medium');
    expect(medium).toEqual([expect.objectContaining({ grade: 'wrong', n: 2, shadow: true })]);
    h.now.value += 31 * DAY;
    h.second.available = false;
    await h.service.tick();
    expect(h.store.gradeCounts().some((g) => g.strength === 'weak' && g.grade === 'right')).toBe(true);
    // Weak grades never count toward the live-ignore recommendation.
    expect(h.service.ignoreLiveEvidence().graded).toBe(2);
  });
});

describe('work-queue ceiling', () => {
  it('a work item is not re-triaged after 30 days while the executor is unavailable (clock paused)', async () => {
    h = await createHarness();
    const id = await h.addItem('k');
    await h.service.tick();
    h.now.value += 45 * DAY;
    const calls = h.calls.length;
    await h.service.tick();
    expect(h.store.get(id)!.state).toBe('work');
    expect(h.calls.length).toBe(calls);
    expect(h.service.summary().executor).toEqual({ available: false, reason: 'not-built' });
  });
});

describe('self-heal flapping breaker and baselines', () => {
  it('a third self-heal episode within 7 days escalates at once as flapping', async () => {
    h = await createHarness();
    await h.addItem('f');
    for (let episode = 0; episode < 3; episode++) {
      h.decide.fn = () => 'not json';
      for (let i = 0; i < 3; i++) { await h.service.tick(); h.now.value += 31_000; }
      h.decide.fn = () => [];
      h.now.value += SELF_HEAL_LADDER_MS[0];
      if (episode < 2) {
        // A canary for an empty decision set fails the schema; give the canary a valid answer instead.
        h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'hold', reason: 'needs-evidence' }));
        await h.service.tick();
        h.store.requeue(1, 'feedback-f', 'test-requeue', { exempt: true, countThrottle: false });
        h.now.value += 31_000;
      }
    }
    expect(h.attention.some((a) => a.id.includes(':flapping:'))).toBe(true);
  });
  it('the summary reports the rule-default and hold-everything baselines', async () => {
    h = await createHarness();
    await h.addItem('b1', { reports: 2 });
    await h.addItem('b2', { reports: 1 });
    h.decide.fn = dispositionFor({ b2: { disposition: 'hold', reason: 'needs-evidence' } });
    await h.service.tick();
    const summary = h.service.summary() as Record<string, any>;
    expect(summary.ruleDefaultAgreement).toMatchObject({ agree: 2, total: 2 });
    expect(summary.holdEverythingAgreement).toMatchObject({ agree: 1, total: 2 });
    expect(summary.workPrecision).toBeNull();
  });
});

describe('review fixes: deadlines, generations, quota order, sampling, action-list stamping', () => {
  it('a second opinion is not started without enough tick time; the item is held needs-review', async () => {
    h = await createHarness({ maxWallClockMs: 80_000 });
    const id = await h.addItem('c', { reports: 2 });
    h.decide.fn = dispositionFor({ c: { disposition: 'ignore', reason: 'not-a-defect', severity: 'critical' } });
    h.callAdvanceMs.value = 60_000; // the triage call used up most of an 80 s tick
    await h.service.tick();
    expect(h.secondCalls).toBe(0);
    expect(h.store.get(id)).toMatchObject({ state: 'hold', reason: 'needs-review' });
    expect(h.store.get(id)!.floors).toContain('f3-out-of-time');
  });

  it('the weekly sample stops at the tick deadline and resumes on the next tick', async () => {
    h = await createHarness({ config: { maxBatchChars: 200_000 }, maxWallClockMs: 80_000 });
    for (const id of ['w1', 'w2', 'w3']) await h.addItem(id);
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'low-value', severity: 'low' }));
    await h.service.tick();
    h.second.advanceMs = 60_000; // each cross-family call takes 60 s of an 80 s tick
    h.now.value += 7 * DAY + 1;
    await h.service.tick();
    const medium = () => h.store.gradeCounts().filter((g) => g.strength === 'medium').reduce((n, g) => n + g.n, 0);
    expect(medium()).toBe(1);
    h.now.value += 31_000;
    await h.service.tick();
    expect(medium()).toBe(2);
    h.now.value += 31_000;
    await h.service.tick();
    expect(medium()).toBe(3);
  });

  it('a decision that already carries a weak grade is still eligible for the cross-family sample', async () => {
    h = await createHarness();
    await h.addItem('q');
    h.decide.fn = dispositionFor({ q: { disposition: 'ignore', reason: 'low-value', severity: 'low' } });
    await h.service.tick();
    const decision = h.store.decisionsSince(0)[0];
    h.store.recordGrade(1, { decisionSequence: decision.sequence, rule: 'quiet-30d', grade: 'right', strength: 'weak', disposition: decision.disposition, shadow: true });
    h.now.value += 7 * DAY + 1;
    await h.service.tick();
    const grades = h.store.gradeCounts();
    expect(grades.some((g) => g.strength === 'weak')).toBe(true);
    expect(grades.some((g) => g.strength === 'medium')).toBe(true);
  });

  it('a fresh authority approval starts with a clean unusable count', async () => {
    h = await createHarness();
    await h.addItem('a');
    h.decide.fn = () => 'not json';
    for (let i = 0; i < 2; i++) { await h.service.tick(); h.now.value += 31_000; }
    h.approve('replace');
    await h.service.tick();
    expect(h.service.summary().authority).toBe('active');
    expect(h.degradations).not.toContain('feedback-triage:authority-unusable');
  });

  it('the quota pause applies before the self-heal canary', async () => {
    h = await createHarness();
    await h.addItem('a');
    h.decide.fn = () => 'not json';
    for (let i = 0; i < 3; i++) { await h.service.tick(); h.now.value += 31_000; }
    expect(h.service.summary().authority).toBe('self-healing');
    const calls = h.calls.length;
    h.quota.value = 95;
    h.now.value += SELF_HEAL_LADDER_MS[0];
    const result = await h.service.tick();
    expect(result.reason).toBe('quota-pause');
    expect(h.calls.length).toBe(calls);
  });

  it('the action list stamps exactly the items it showed (authority line first, the rest wait)', async () => {
    h = await createHarness({ config: { maxBatchChars: 200_000 } });
    h.second.verdict = false;
    for (let i = 0; i < 12; i++) await h.addItem(`v${i}`, { reports: 2 });
    h.decide.fn = (packets) => packets.map((p) => decisionRow(p.clusterId, { disposition: 'ignore', reason: 'not-a-defect', severity: 'high' }));
    await h.service.tick();
    h.approve('revoke');
    const first = await h.service.sendActionList();
    expect(first.sent).toBe(true);
    const text = h.attention.at(-1)!.description!;
    const shownHolds = text.split('\n').filter((l) => l.includes('Held for review')).length;
    expect(text).toContain('Approve the feedback sorting model');
    expect(shownHolds).toBe(9);
    expect(h.store.inState('hold').filter((r) => r.notifiedAt !== null)).toHaveLength(9);
    h.now.value += DAY;
    await h.service.sendActionList();
    const second = h.attention.at(-1)!.description!;
    expect(second).not.toContain('Approve the feedback sorting model');
    expect(second.split('\n').filter((l) => l.includes('Held for review'))).toHaveLength(3);
  });
});
