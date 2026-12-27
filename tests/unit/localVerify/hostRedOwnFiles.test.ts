/**
 * A red run of main at GitHub asks this machine for the files it names, also while a full check of
 * main is due: that check belongs to the clock (once a day). On 27 December 2026 the first such red
 * named one file and started a full check of main by day instead.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupHarnessDirs, harness, HOUR, MIN, sha } from '../../helpers/operatorQueueHarness.js';
import { MAIN_VERIFY_LIMITS } from '../../../src/localVerify/mainHealth.js';
import type { LocalVerifyServiceSeams } from '../../../src/localVerify/LocalVerifyService.js';

afterEach(cleanupHarnessDirs);

const files = ['tests/unit/dead-job-pane-cleanup.test.ts'];
const proven = sha('9');
const head = sha('b');

interface Inner {
  seams: LocalVerifyServiceSeams;
  localMainBaselineAt: number | null; equalTreeMainCredits: number; localFullMainParent: string | null;
  lastMainBaselineRequestAt: number | null; baselinePriorityUsed: boolean;
  trust(): { anchor?: { head: string; finishedAt: string }; notLocallyVerifiedAt: number | null };
  saveTrust(): boolean; checkHostMain(): Promise<void>; maybeEnqueueLocalCorroboration(): void; mainBaselineRequired(): boolean;
  enqueueMain(sha: string, why: 'head-changed' | 'rerun', mustRun?: boolean, focus?: string[]): void;
}

/** Main is healthy and checked by the clock, and a full check is due: its credit is used up, or the server has just started. */
async function due(o: { byClock?: boolean; checkedMainBefore?: boolean; afterStart?: boolean } = {}) {
  let h = harness({ watermark: { lastGreenHead: proven } });
  if (o.checkedMainBefore ?? true) {
    const saved = h.svc as unknown as Inner;
    saved.trust().anchor = { head: proven, finishedAt: new Date(h.now() - HOUR).toISOString() };
    saved.saveTrust();
  }
  if (o.afterStart) { // a new process on the same files: only what was saved is left
    h.svc.shutdown();
    h = harness({ stateDir: h.stateDir });
  }
  const p = h.svc as unknown as Inner;
  p.seams.isAncestor = async (a, b) => a === proven || a === b;
  h.svc.setMainCheckByClock(() => o.byClock ?? true);
  await h.svc.boot();
  h.svc.noteMainHead(head, false);
  if (o.afterStart) expect(p.localMainBaselineAt).toBeNull();
  else {
    p.localMainBaselineAt = h.now() - HOUR;
    p.equalTreeMainCredits = MAIN_VERIFY_LIMITS.maxEqualTreeCredits;
  }
  p.seams.hostMainRun = async () => ({ id: 52107811534, sha: proven, red: true });
  p.seams.hostRunFailures = async () => ({ files, rest: [] });
  const read = async () => { h.advance(5 * MIN); await p.checkHostMain(); await h.settle(); };
  return { h, p, read };
}

describe('a red run of main at GitHub while a full check of main is due', () => {
  it.each([
    ['its credit is used up', {}],
    ['the server has just started', { afterStart: true }],
  ])('because %s: runs only the named files, proves nothing about main, and leaves the full check to the clock', async (_name, o) => {
    const { h, p, read } = await due(o);
    const proof = () => [p.localMainBaselineAt, p.equalTreeMainCredits, p.localFullMainParent, p.lastMainBaselineRequestAt,
      p.baselinePriorityUsed, p.trust().anchor?.head, p.trust().notLocallyVerifiedAt, h.svc.mainHealth().lastGreenHead];
    try {
      const before = proof();
      expect(p.mainBaselineRequired()).toBe(true);
      await read();
      expect(h.spawned).toHaveLength(1);
      expect(h.inputOf(0)).toMatchObject({ kind: 'main', headSha: head, mainFailureFiles: files });
      await h.finish(0, { kind: 'main-focus', files, headSha: head, outcome: 'passed' });
      await read();
      expect(h.spawned).toHaveLength(1);
      expect(h.auditsOf('host-main-red-answer')).toMatchObject([{ answer: 'passed' }]);
      expect(proof()).toEqual(before);
      expect(p.mainBaselineRequired()).toBe(true);
      h.advance(24 * HOUR); // the clock's hour has passed
      p.maybeEnqueueLocalCorroboration();
      await h.settle();
      expect(h.spawned).toHaveLength(2);
      expect(h.inputOf(1)).toMatchObject({ kind: 'main', headSha: head });
      expect(h.inputOf(1)).not.toHaveProperty('mainFailureFiles');
    } finally { h.svc.shutdown(); }
  });

  it.each([
    ['no clock checks main', { byClock: false }],
    ['this machine never checked main itself', { checkedMainBefore: false }],
    ['it never did and has just started', { checkedMainBefore: false, afterStart: true }],
  ])('runs the full check as before when %s', async (_name, o) => {
    const { h, read } = await due(o);
    try {
      await read();
      expect(h.inputOf(0)).toMatchObject({ kind: 'main', headSha: head });
      expect(h.inputOf(0)).not.toHaveProperty('mainFailureFiles');
    } finally { h.svc.shutdown(); }
  });

  it('a few files asked for by this machine\'s own red still become the full check that is due', async () => {
    const { h, p } = await due();
    try {
      p.enqueueMain(head, 'head-changed', true, files);
      await h.settle();
      expect(h.inputOf(0)).toMatchObject({ kind: 'main', headSha: head });
      expect(h.inputOf(0)).not.toHaveProperty('mainFailureFiles');
    } finally { h.svc.shutdown(); }
  });
});
