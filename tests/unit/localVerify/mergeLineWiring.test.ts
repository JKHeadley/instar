/**
 * Tier-1 tests for wireMergeLine (the merge line, CMT-980): the hand-off reaches the
 * watcher only through the live kill switch and, with live status posting, only once
 * GitHub holds `success` for the head (posted now and read back); an unknown head is
 * listed first. Both sides of every rule.
 */

import { describe, expect, it } from 'vitest';
import { HANDOFF_SETTINGS_HELD, wireMergeLine, type MergeLineStatusView, type MergeLineWatcher } from '../../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyService, MergeHandoff } from '../../../src/localVerify/LocalVerifyService.js';
import type { LocalVerifyRecord } from '../../../src/localVerify/record.js';

const sha = (c: string) => c.repeat(40);
const rec = (over: Partial<LocalVerifyRecord> = {}): LocalVerifyRecord => ({
  repo: 'JKHeadley/instar', pr: 7, headSha: sha('a'), baseSha: sha('b'), baseRefName: 'main', mergeTree: sha('d'),
  lanes: [{ name: 'unit', gating: true, files: 1, tests: 3, passed: 3, failed: 0, skipped: 0, todo: 0, seconds: 1 }],
  nodeVersion: 'v24', machineId: 'm1', startedAt: '2026-10-23T10:00:00.000Z', finishedAt: '2026-10-23T10:20:00.000Z',
  outcome: 'success', harnessChanging: false, protectedPath: false, skipsAdded: false, testsRemoved: false,
  verifierVersion: 'vh3:x', policyHash: 'p', ...over,
});

function fakeService(): { service: LocalVerifyService; handoff: () => MergeHandoff | null } {
  let fn: MergeHandoff | null = null;
  const service = { setMergeHandoff: (f: MergeHandoff | null) => { fn = f; } } as unknown as LocalVerifyService;
  return { service, handoff: () => fn };
}

function watcher() {
  const calls: Array<{ pr: number; head: string; expectedBaseSha?: string; proof?: 'current-base' | 'stacked' }> = [];
  const w: MergeLineWatcher = { tick: async ({ handoff }) => { calls.push(handoff); return { acted: true, reason: 'merged' }; } };
  return { w, calls };
}

function status(over: Partial<{ known: boolean; state: string | null; live: boolean; submitThrows: boolean }> = {}) {
  const log: string[] = [];
  let known = over.known ?? true;
  const st: MergeLineStatusView = {
    knowsHead: () => known,
    awaitPass: async () => { log.push('pass'); known = true; return {}; },
    submit: async (h, trigger) => { log.push(`submit:${trigger}:${h.slice(0, 4)}`); if (over.submitThrows) throw new Error('post failed'); },
    headState: () => (over.state === undefined ? 'success' : over.state),
    postingLive: () => over.live ?? true,
  };
  return { st, log };
}

describe('wireMergeLine', () => {
  it('without a watcher the line is inert (detached, reason named)', () => {
    const f = fakeService();
    expect(wireMergeLine({ service: f.service, watcher: null, status: null, enabled: () => true })).toEqual({ wired: false, reason: 'no-watcher' });
    expect(f.handoff()).toBeNull();
  });

  it('posts the head\'s status now, reads it back, and hands exactly (pr, head) to the watcher', async () => {
    const f = fakeService();
    const w = watcher();
    const s = status();
    expect(wireMergeLine({ service: f.service, watcher: w.w, status: s.st, enabled: () => true })).toEqual({ wired: true, reason: null });
    const r = await f.handoff()!(rec(), { baseIsCurrentMain: true, currentMainHead: sha('b') });
    expect(r).toEqual({ acted: true, reason: 'merged' });
    expect(w.calls).toEqual([{ pr: 7, head: sha('a') }]);
    expect(s.log).toEqual([`submit:merge-line:${sha('a').slice(0, 4)}`]);
  });

  it('a head the loop has not listed is listed first (the running pass, or one now), then posted', async () => {
    const f = fakeService();
    const w = watcher();
    const s = status({ known: false });
    wireMergeLine({ service: f.service, watcher: w.w, status: s.st, enabled: () => true });
    await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null });
    expect(s.log).toEqual(['pass', `submit:merge-line:${sha('a').slice(0, 4)}`]);
    expect(w.calls).toHaveLength(1);
  });

  it('with live posting, a head GitHub does not hold `success` for is NOT handed off (no ladder attempt burned); dry-run posting proceeds', async () => {
    for (const state of ['pending', 'failure', null]) {
      const f = fakeService();
      const w = watcher();
      wireMergeLine({ service: f.service, watcher: w.w, status: status({ state }).st, enabled: () => true });
      expect(await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null })).toEqual({ acted: false, reason: `status-${state ?? 'absent'}` });
      expect(w.calls).toHaveLength(0);
    }
    const f = fakeService();
    const w = watcher();
    wireMergeLine({ service: f.service, watcher: w.w, status: status({ state: null, live: false }).st, enabled: () => true });
    expect(await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null })).toEqual({ acted: true, reason: 'merged' });
  });

  it('a failed post is not fatal: the read-back decides', async () => {
    const f = fakeService();
    const w = watcher();
    wireMergeLine({ service: f.service, watcher: w.w, status: status({ submitThrows: true, state: 'success' }).st, enabled: () => true });
    expect(await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null })).toEqual({ acted: true, reason: 'merged' });
  });

  it('the kill switch is read at hand-off time: off ⇒ nothing is posted or merged', async () => {
    const f = fakeService();
    const w = watcher();
    const s = status();
    let on = false;
    wireMergeLine({ service: f.service, watcher: w.w, status: s.st, enabled: () => on });
    expect(await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null })).toEqual({ acted: false, reason: 'disabled' });
    expect(s.log).toEqual([]);
    on = true;
    expect(await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null })).toEqual({ acted: true, reason: 'merged' });
  });

  it('without a status loop the hand-off goes straight to the watcher', async () => {
    const f = fakeService();
    const w = watcher();
    wireMergeLine({ service: f.service, watcher: w.w, status: null, enabled: () => true });
    expect(await f.handoff()!(rec(), { baseIsCurrentMain: null, currentMainHead: null })).toEqual({ acted: true, reason: 'merged' });
  });

  it('forwards the authoritative base pin from the tree proof to the merge watcher', async () => {
    const f = fakeService();
    const w = watcher();
    wireMergeLine({ service: f.service, watcher: w.w, status: null, enabled: () => true });
    const expectedBaseSha = sha('c');
    await f.handoff()!(rec(), { baseIsCurrentMain: true, currentMainHead: expectedBaseSha,
      stackedTreeProof: { expectedBaseSha, testedBaseSha: sha('b'), testedTree: sha('d'), prospectiveTree: sha('d'), potentialMergeCommitSha: sha('e') } });
    expect(w.calls).toEqual([{ pr: 7, head: sha('a'), expectedBaseSha, proof: 'stacked' }]);
  });

  // current-base-read-retry (#4661, 12 Dec 2026): the proof kind is named explicitly, and a hold
  // caused only by unreadable GitHub settings is a transient read failure, never a policy answer.
  it('names a current-main proof as current-base for the watcher', async () => {
    const f = fakeService();
    const w = watcher();
    wireMergeLine({ service: f.service, watcher: w.w, status: null, enabled: () => true });
    await f.handoff()!(rec(), { baseIsCurrentMain: true, currentMainHead: sha('b'), expectedBaseSha: sha('b') });
    expect(w.calls).toEqual([{ pr: 7, head: sha('a'), expectedBaseSha: sha('b'), proof: 'current-base' }]);
  });

  it('a pending status held only by unreadable settings is handoff-held:settings-unreadable on a current-main proof; any other hold stays status-pending', async () => {
    for (const [hold, ctx, expected] of [
      ['settings-unreadable', { expectedBaseSha: sha('b') }, HANDOFF_SETTINGS_HELD],
      ['awaiting-edit-a', { expectedBaseSha: sha('b') }, 'status-pending'],
      ['settings-unreadable', {}, 'status-pending'],
      [null, { expectedBaseSha: sha('b') }, 'status-pending'],
    ] as const) {
      const f = fakeService();
      const w = watcher();
      const s = status({ state: 'pending' });
      s.st.localHoldReason = () => hold;
      wireMergeLine({ service: f.service, watcher: w.w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), { baseIsCurrentMain: true, currentMainHead: sha('b'), ...ctx })).toEqual({ acted: false, reason: expected });
      expect(w.calls).toHaveLength(0);
    }
  });

  it('the watcher falling back to the actions floor is settings-held only while the settings are unreadable', async () => {
    for (const [hold, expected] of [['settings-unreadable', HANDOFF_SETTINGS_HELD], ['verifier-disabled', 'floor-actions']] as const) {
      const f = fakeService();
      const s = status();
      s.st.localHoldReason = () => hold;
      const w: MergeLineWatcher = { tick: async () => ({ acted: false, reason: 'floor-actions' }) };
      wireMergeLine({ service: f.service, watcher: w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), { baseIsCurrentMain: true, currentMainHead: sha('b'), expectedBaseSha: sha('b') })).toEqual({ acted: false, reason: expected });
    }
  });

  it('an unreadable hold reason is never treated as transient', async () => {
    const f = fakeService();
    const s = status({ state: 'pending' });
    s.st.localHoldReason = () => { throw new Error('boom'); };
    wireMergeLine({ service: f.service, watcher: watcher().w, status: s.st, enabled: () => true });
    expect(await f.handoff()!(rec(), { baseIsCurrentMain: true, currentMainHead: sha('b'), expectedBaseSha: sha('b') })).toEqual({ acted: false, reason: 'status-pending' });
  });
  // r1 (Chief f86afa3e): the settings hold is sampled before and after every asynchronous read,
  // because GitHub's settings can recover while the status pass, the post or the watcher is awaited.
  describe('settings hold sampled around the asynchronous reads (r1)', () => {
    const cur = { baseIsCurrentMain: true, currentMainHead: sha('b'), expectedBaseSha: sha('b') } as const;
    const sequence = (reasons: Array<string | null>) => { let i = 0; return () => reasons[Math.min(i++, reasons.length - 1)]; };

    it('settings recover while the status post is awaited: still the transient settings hold (kept for the retry)', async () => {
      const f = fakeService();
      const w = watcher();
      const s = status({ state: 'pending' });
      let recovered = false;
      s.st.localHoldReason = () => (recovered ? null : 'settings-unreadable');
      const submit = s.st.submit;
      s.st.submit = async (h, t) => { await submit(h, t); recovered = true; };
      wireMergeLine({ service: f.service, watcher: w.w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), cur)).toEqual({ acted: false, reason: HANDOFF_SETTINGS_HELD });
      expect(w.calls).toHaveLength(0);
    });

    it('settings recover while the watcher is awaited: floor-actions is still the transient settings hold', async () => {
      const f = fakeService();
      const s = status();
      let recovered = false;
      s.st.localHoldReason = () => (recovered ? null : 'settings-unreadable');
      const w: MergeLineWatcher = { tick: async () => { recovered = true; return { acted: false, reason: 'floor-actions' }; } };
      wireMergeLine({ service: f.service, watcher: w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), cur)).toEqual({ acted: false, reason: HANDOFF_SETTINGS_HELD });
    });

    it('a policy hold after the await is permanent, even if the settings were unreadable before', async () => {
      const f = fakeService();
      const s = status({ state: 'pending' });
      s.st.localHoldReason = sequence(['settings-unreadable', 'awaiting-edit-a']);
      wireMergeLine({ service: f.service, watcher: watcher().w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), cur)).toEqual({ acted: false, reason: 'status-pending' });
    });

    it('a posted failure is a real answer while the settings are unreadable', async () => {
      const f = fakeService();
      const s = status({ state: 'failure' });
      s.st.localHoldReason = () => 'settings-unreadable';
      wireMergeLine({ service: f.service, watcher: watcher().w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), cur)).toEqual({ acted: false, reason: 'status-failure' });
    });

    it('review and policy refusals from the watcher pass through unchanged while the settings are unreadable', async () => {
      for (const reason of ['refused:code-owner-review', 'handoff-not-eligible:held', 'current-base-pr-absent']) {
        const f = fakeService();
        const s = status();
        s.st.localHoldReason = () => 'settings-unreadable';
        const w: MergeLineWatcher = { tick: async () => ({ acted: false, reason }) };
        wireMergeLine({ service: f.service, watcher: w, status: s.st, enabled: () => true });
        expect(await f.handoff()!(rec(), cur)).toEqual({ acted: false, reason });
      }
    });

    it('settings that were never unreadable leave floor-actions as it is (no bypass of the floor)', async () => {
      const f = fakeService();
      const s = status();
      s.st.localHoldReason = sequence([null, 'verifier-disabled']);
      const w: MergeLineWatcher = { tick: async () => ({ acted: false, reason: 'floor-actions' }) };
      wireMergeLine({ service: f.service, watcher: w, status: s.st, enabled: () => true });
      expect(await f.handoff()!(rec(), cur)).toEqual({ acted: false, reason: 'floor-actions' });
    });
  });
});
