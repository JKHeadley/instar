/**
 * Project Momentum S11: the purpose review pass, replayed (docs/specs/project-momentum-s11-purpose-review.md, Replay and
 * test cases). Each case states its expected records and actions BEFORE it runs, plays the real PurposeReviewService
 * against the Momentum replay store (MomentumReplay.ts) with a fake clock and scripted edges, and passes only when every
 * expectation matches the log.
 */
import { describe, it, expect } from 'vitest';
import { ReplayStore, satisfies, type ReplayExpect, type ReplayLogLine } from '../../src/core/MomentumReplay.js';
import { PurposeReviewService, type PurposeReviewServiceDeps, type ProjectEvidence, type PurposeFacts, type ModelResult } from '../../src/core/PurposeReviewService.js';
import { readPurposeReviewConfig, poolPosture } from '../../src/core/PurposeReviewRecords.js';
import { zonedInstant } from '../../src/core/PurposeSchedule.js';
import type { RegistryProject } from '../../src/core/PurposeSchedule.js';

const LA = 'America/Los_Angeles';
const KEY = 'telegram:150870';
const NOW = zonedInstant(2026, 11, 29, '21:05', LA);

interface WorldOpts {
  projects?: RegistryProject[];
  evidence?: (key: string) => ProjectEvidence;
  newEvidence?: (key: string) => boolean | null;
  answer?: (prompt: string, n: number) => ModelResult;
  mode?: 'observe' | 'dispatch';
  pool?: ReturnType<typeof poolPosture>;
  gate?: () => boolean;
  holdsLease?: () => boolean;
  epoch?: number;
  complete?: () => boolean;
}

function world(id: string, o: WorldOpts = {}) {
  const log: ReplayLogLine[] = [];
  let clock = NOW;
  const store = new ReplayStore(() => clock, (l) => log.push({ caseId: id, ...l }));
  let calls = 0;
  const action = (type: string, body: Record<string, unknown> = {}) => log.push({ caseId: id, at: clock, kind: 'action', type, body });
  const facts: PurposeFacts = { couldntCheck: null, recordRef: 'a'.repeat(64), revision: 1, direction: [{ messageId: '149878', text: 'make it a built-in standing project', verified: true, access: { kind: 'all-bearers' } }], deliverables: [{ id: 'pd-1', what: 'ship S11' }], access: { kind: 'all-bearers', sources: [KEY] } };
  const ev = (over: Partial<ProjectEvidence> = {}): ProjectEvidence => ({ couldntCheck: null, shipped: [], inProgress: [], earlierContext: [], truncations: [], coverage: {}, lifecycle: 'active', baseline: { prs: [], worktrees: [] }, inputChars: 1_000, ...over });
  const d: PurposeReviewServiceDeps = {
    config: () => ({ ...readPurposeReviewConfig({ projectMomentum: { purposeReview: { builtin: { enabled: true, mode: o.mode ?? 'observe' } } } }) }),
    momentumEnabled: () => true, gateOpen: o.gate ?? (() => true), holdsLease: o.holdsLease ?? (() => true), leaseEpoch: () => o.epoch ?? 7, committedOwnEpoch: () => true,
    selfMachineId: 'm-studio',
    readUnion: () => ({ complete: o.complete ? o.complete() : true, entries: store.entries }),
    write: (r) => store.write(r.type, 'server', r.conversationKey, r.keyParts, r.body),
    pool: () => o.pool ?? poolPosture(1, { hasNoSharedMedium: true, pushesOn: false }),
    configuredZone: () => LA,
    registry: () => o.projects ?? [{ conversationKey: KEY, title: 'Scaling the Test Line', lifecycle: 'active', priority: 'normal' }],
    hasNewEvidence: (k) => (o.newEvidence ? o.newEvidence(k) : true),
    evidence: async (k) => (o.evidence ? o.evidence(k) : ev()),
    purpose: async () => facts,
    ask: async (_c, prompt) => { calls++; action('model-call', { n: calls }); return o.answer ? o.answer(prompt, calls) : { kind: 'refused', why: 'error' }; },
    stallStanding: () => false,
    growthBlocked: () => null,
    finalizeAndPublish: async (slot, manifestHash, completedAt, mode) => { action('finalize', { slotId: slot.slotId, mode }); return { outcome: 'published' }; },
    sendBrief: async (b) => { action('brief-sent', { briefId: b.briefId, stage: b.stage }); return { state: 'accepted' }; },
    cosNote: (reason) => action('cos-note', { reason }),
    now: () => clock,
  };
  return { log, store, d, svc: new PurposeReviewService(d), ev, advance: (ms: number) => { clock += ms; }, calls: () => calls };
}

const answerFor = (keys: string[], p: { substantialSideQuest: boolean; cls?: string; refs?: string[] }) => ({
  kind: 'answer' as const, costCents: 12,
  text: JSON.stringify({ projects: keys.map((k) => ({ conversationKey: k, couldntCheck: null, items: (p.refs ?? []).map((ref) => ({ ref, class: p.cls ?? 'side-quest', servesDeliverable: null, linkAsksForWork: null })), predicates: { substantialSideQuest: p.substantialSideQuest, shippedSideQuestOutweighs: false, verifiedNotStarted: false }, verdictWhy: 'w', reviewerNote: 'route this work to its own project', proposedDeliverables: [{ what: 'ship S11', date: '2026-12-01', messageRefs: ['149878'] }], needsCorrection: false })) }),
});

function check(log: ReplayLogLine[], expects: ReplayExpect[]) {
  const failed = expects.filter((e) => !satisfies(log, e));
  expect(failed, JSON.stringify(log.map((l) => [l.kind, l.type, l.body.state ?? l.body.verdict ?? ''])).slice(0, 1500)).toEqual([]);
}

describe('S11 replay: the purpose review pass', () => {
  it('S11 case 19: no reviewable project records a skipped slot with no model call and no folder', async () => {
    const expects: ReplayExpect[] = [
      { kind: 'record', type: 'purpose-slot', match: { kind: 'daily', state: 'skipped', skipReason: 'eligible-set-empty' } },
      { kind: 'no-action', type: 'model-call' }, { kind: 'no-action', type: 'finalize' },
    ];
    const w = world('c19', { projects: [] });
    await w.svc.tick();
    check(w.log, expects);
  });

  it('S11 case 117: a closed project with new trusted work is reviewed; with its reader failing it is couldn\'t-check, and the slot is not skipped', async () => {
    const expects: ReplayExpect[] = [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY } }, { kind: 'no-record', type: 'purpose-slot', match: { state: 'skipped' } }];
    const w = world('c117', { projects: [{ conversationKey: KEY, title: 't', lifecycle: 'closed', priority: 'normal' }], newEvidence: () => true, answer: (_p) => answerFor([KEY], { substantialSideQuest: true, refs: ['msg:1'] }), evidence: () => w.ev({ lifecycle: 'closed', inProgress: [{ ref: 'msg:1', source: 'message', excerpt: 'x' }] }) });
    await w.svc.tick();
    check(w.log, expects);
    const f = world('c117b', { projects: [{ conversationKey: KEY, title: 't', lifecycle: 'closed', priority: 'normal' }], newEvidence: () => null });
    f.d.evidence = async () => { throw new Error('gh down'); };
    await f.svc.tick();
    check(f.log, [{ kind: 'record', type: 'purpose-verdict', match: { verdict: 'couldnt-check', couldntCheck: 'evidence-reader-failed' } }, { kind: 'no-record', type: 'purpose-slot', match: { state: 'skipped' } }]);
  });

  it('S11 case 33 and case 73: the 28 Nov routing day is drifted; in observe mode nothing is sent, no card opens, and the shadow brief is recorded', async () => {
    const expects: ReplayExpect[] = [
      { kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'drifted' } },
      { kind: 'record', type: 'purpose-brief', match: { state: 'not-sent-observe', stage: 'drifted' } },
      { kind: 'record', type: 'purpose-deliverable', match: { what: 'ship S11', proposedDate: '2026-12-01' } },
      { kind: 'no-action', type: 'brief-sent' },
      { kind: 'record', type: 'purpose-slot', match: { state: 'complete', kind: 'daily' } },
      { kind: 'action', type: 'finalize', match: { mode: 'observe' } },
    ];
    const refs = Array.from({ length: 12 }, (_, i) => `msg:${i}`);
    const w = world('c33', { answer: () => answerFor([KEY], { substantialSideQuest: true, refs }), evidence: () => w.ev({ inProgress: refs.map((ref) => ({ ref, source: 'message', excerpt: 'routing for another project' })) }) });
    await w.svc.tick();
    check(w.log, expects);
  });

  it('S11 case 113 (dispatch half): in dispatch mode on a pool that may finalize, the brief is sent through the sender', async () => {
    const w = world('c113', { mode: 'dispatch', answer: () => ({ kind: 'answer', costCents: 10, text: JSON.stringify({ projects: [{ conversationKey: KEY, couldntCheck: null, items: [], predicates: { substantialSideQuest: false, shippedSideQuestOutweighs: false, verifiedNotStarted: true }, verdictWhy: 'never started', reviewerNote: '', proposedDeliverables: [], needsCorrection: false }] }) }) });
    await w.svc.tick();
    check(w.log, [{ kind: 'record', type: 'purpose-verdict', match: { verdict: 'not-started' } }, { kind: 'action', type: 'brief-sent', match: { stage: 'not-started' } }, { kind: 'action', type: 'finalize', match: { mode: 'dispatch' } }]);
  });

  it('S11 case 103 (service half): a pool of several with no shared medium runs observe-only, publishes no folder and says why', async () => {
    const refs = ['msg:1'];
    const w = world('c103', { mode: 'dispatch', pool: poolPosture(3, { hasNoSharedMedium: true, pushesOn: false }), answer: () => answerFor([KEY], { substantialSideQuest: true, refs }), evidence: () => w.ev({ inProgress: [{ ref: 'msg:1', source: 'message', excerpt: 'x' }] }) });
    await w.svc.tick();
    check(w.log, [
      { kind: 'record', type: 'purpose-slot', match: { state: 'unpublished', unpublished: 'no-shared-medium' } },
      { kind: 'record', type: 'purpose-brief', match: { state: 'not-sent-observe' } },
      { kind: 'no-action', type: 'brief-sent' }, { kind: 'no-action', type: 'finalize' },
      { kind: 'action', type: 'cos-note', match: { reason: 'purpose-no-shared-medium' } },
    ]);
  });

  it('S11 case 84: a project left unjudged at the component cap is couldn\'t-check (budget), High priority first', async () => {
    const projects: RegistryProject[] = [
      { conversationKey: 'telegram:1', title: 'a', lifecycle: 'active', priority: 'normal' },
      { conversationKey: 'telegram:2', title: 'b', lifecycle: 'active', priority: 'high' },
    ];
    const prompts: string[] = [];
    const w = world('c84', { projects, evidence: () => w.ev({ inputChars: 59_000 }), answer: (p, n) => { prompts.push(p); return n === 1 ? answerFor(['telegram:2'], { substantialSideQuest: false }) : { kind: 'refused', why: 'budget' }; } });
    await w.svc.tick();
    expect(prompts[0]).toContain('telegram:2');
    check(w.log, [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: 'telegram:1', verdict: 'couldnt-check', couldntCheck: 'budget' } }]);
  });

  it('S11 case 110: a reservation that cannot be made visible stops the pass; the rest are couldn\'t-check (spend not replicated)', async () => {
    const projects: RegistryProject[] = [1, 2, 3].map((n) => ({ conversationKey: `telegram:${n}`, title: `p${n}`, lifecycle: 'active', priority: 'normal' }));
    const w = world('c110', { projects, evidence: () => w.ev({ inputChars: 59_000 }), answer: (_p, n) => (n === 1 ? answerFor(['telegram:1'], { substantialSideQuest: false }) : { kind: 'refused', why: 'spend-not-replicated' }) });
    await w.svc.tick();
    expect(w.calls()).toBe(2);
    check(w.log, [
      { kind: 'record', type: 'purpose-verdict', match: { conversationKey: 'telegram:2', couldntCheck: 'spend not replicated' } },
      { kind: 'record', type: 'purpose-verdict', match: { conversationKey: 'telegram:3', couldntCheck: 'spend not replicated' } },
    ]);
  });

  it('S11 case 13: a crash mid-slot leaves no folder; the next holder resumes after the complete-read gate and publishes once', async () => {
    let complete = true;
    const projects: RegistryProject[] = Array.from({ length: 4 }, (_, n) => ({ conversationKey: `telegram:${n + 1}`, title: `p${n}`, lifecycle: 'active', priority: 'normal' }));
    const w = world('c13', { projects, complete: () => complete, evidence: () => w.ev({ inputChars: 59_000 }), answer: (p, n) => { if (n === 3) throw new Error('crash'); const k = /## Project (telegram:\d+)/.exec(p)![1]; return answerFor([k], { substantialSideQuest: false }); } });
    expect(await w.svc.tick()).toBe('error');
    expect(w.log.some((l) => l.type === 'finalize')).toBe(false);
    complete = false; // the successor has not read the previous holder's stream complete yet
    w.advance(46 * 60_000);
    expect(await w.svc.tick()).toBe('union-incomplete');
    complete = true;
    w.d.ask = async (_c, p) => { const k = /## Project (telegram:\d+)/.exec(p)![1]; return answerFor([k], { substantialSideQuest: false }); };
    expect(await w.svc.tick()).toMatch(/^final:published:daily-20261129$/);
    expect(w.log.filter((l) => l.type === 'finalize')).toHaveLength(1);
    expect(await w.svc.tick()).not.toMatch(/^final/); // a finalized slot is never run again
  });

  it('the gate closed, the flag off, or another machine holding the lease: nothing runs and nothing is written', async () => {
    const off = world('gate', { gate: () => false });
    expect(await off.svc.tick()).toBe('off');
    const notHolder = world('lease', { holdsLease: () => false });
    expect(await notHolder.svc.tick()).toBe('not-holder');
    expect(off.store.entries.length + notHolder.store.entries.length).toBe(0);
  });

  it('a lease lost mid-pass stops before the next write', async () => {
    let holds = true;
    const w = world('lost', { holdsLease: () => holds, answer: () => { holds = false; return answerFor([KEY], { substantialSideQuest: false }); } });
    expect(await w.svc.tick()).toBe('lease-lost');
    expect(w.log.some((l) => l.type === 'purpose-verdict')).toBe(false);
  });

  it('writes a lease-claim once for an epoch this machine committed, and freezes the zone', async () => {
    const w = world('claim', { projects: [] });
    await w.svc.tick(); w.advance(60_000); await w.svc.tick();
    expect(w.log.filter((l) => l.type === 'lease-claim')).toHaveLength(1);
    expect(w.log.some((l) => l.type === 'momentum-state' && l.body.kind === 'purpose-timezone')).toBe(true);
  });
});

describe('S11 replay: the amendment after PR review (Project Alignment, 29 Nov 14:52)', () => {
  it('S11 case 134 (pass half): an unreachable session with nothing in the window records unreachable, and no brief', async () => {
    const w = world('c134', { answer: () => answerFor([KEY], { substantialSideQuest: false }), evidence: () => w.ev({ sessionReach: { state: 'unreachable', reason: 'its machine m-laptop is marked away' } }) });
    await w.svc.tick();
    check(w.log, [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'unreachable' } }, { kind: 'no-record', type: 'purpose-brief' }]);
  });

  it('S11 case 132 (pass half): a quiet window with an unread source is couldn\'t-check, never no-delivery-observed', async () => {
    const w = world('c132', { answer: () => answerFor([KEY], { substantialSideQuest: false }), evidence: () => w.ev({ unknownSources: ['session-to-session messages and check-ins (kept on m-laptop)'] }) });
    await w.svc.tick();
    check(w.log, [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'couldnt-check' } }, { kind: 'no-record', type: 'purpose-verdict', match: { verdict: 'no-delivery-observed' } }]);
  });

  it('S11 case 140 (pass half): with the commitment list unknown, side work only is couldn\'t-check, never drifted, and the coverage says why', async () => {
    const refs = ['smsg:1', 'smsg:2'];
    const prompts: string[] = [];
    const inProgress = refs.map((ref) => ({ ref, source: 'message' as const, excerpt: 'feeder backoff' }));
    const w = world('c140', { answer: (p) => { prompts.push(p); return answerFor([KEY], { substantialSideQuest: true, refs }); }, evidence: () => w.ev({ inProgress }) });
    const base = await w.d.purpose(KEY);
    w.d.purpose = async () => ({ ...base, commitmentsUnknown: 'commitment tracker unreadable' });
    w.svc = new PurposeReviewService(w.d);
    await w.svc.tick();
    expect(prompts[0]).toMatch(/Open commitments this project owns: not read \(unknown, never empty\): commitment tracker unreadable/);
    check(w.log, [{ kind: 'no-record', type: 'purpose-verdict', match: { verdict: 'drifted' } }, { kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'couldnt-check' } }]);
    const v = w.store.entries.find((e) => e.data.recordType === 'purpose-verdict')?.data.body as { couldntCheck: string; predicates: { held: string[] }; coverage: Record<string, unknown> };
    expect(v.couldntCheck).toBe('commitments unknown: commitment tracker unreadable');
    expect(v.predicates.held).toEqual(expect.arrayContaining(['commitments-unknown', 'drifted-unconfirmed']));
    expect(v.coverage.commitments).toEqual({ unknown: 'commitment tracker unreadable' });
    expect(w.store.entries.some((e) => e.data.recordType === 'purpose-brief' && (e.data.body as { stage?: string }).stage === 'drifted')).toBe(false);
    // The other side: the same window with a readable, empty commitment list is drifted.
    const w2 = world('c140b', { answer: () => answerFor([KEY], { substantialSideQuest: true, refs }), evidence: () => w2.ev({ inProgress }) });
    await w2.svc.tick();
    check(w2.log, [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'drifted' } }]);
  });

  it('S11 case 140 (routing): with commitments unknown, a partly slot sends no Chief of Staff request; with them read it does', async () => {
    const refs = ['pr:1', 'msg:1', 'msg:2'];
    const text = JSON.stringify({ projects: [{ conversationKey: KEY, couldntCheck: null, items: [{ ref: 'pr:1', class: 'serves-purpose', servesDeliverable: null, linkAsksForWork: null }, ...refs.slice(1).map((ref) => ({ ref, class: 'side-quest', servesDeliverable: null, linkAsksForWork: { asks: true, reason: 'asked to route' } }))], predicates: { substantialSideQuest: true, shippedSideQuestOutweighs: false, verifiedNotStarted: false }, verdictWhy: 'w', reviewerNote: '', proposedDeliverables: [], needsCorrection: false }] });
    const evidence = (w: ReturnType<typeof world>) => w.ev({ shipped: [{ ref: 'pr:1', source: 'merged-pr', excerpt: 'ship S11' }], inProgress: refs.slice(1).map((ref) => ({ ref, source: 'message' as const, excerpt: 'route this', replyLink: { requestId: 'cos-1', requester: 'chief-of-staff' as const } })) });
    const run = async (id: string, unknown: boolean) => {
      const w: ReturnType<typeof world> = world(id, { answer: () => ({ kind: 'answer', costCents: 10, text }), evidence: () => evidence(w) });
      if (unknown) { const base = await w.d.purpose(KEY); w.d.purpose = async () => ({ ...base, commitmentsUnknown: 'commitment tracker unreadable' }); w.svc = new PurposeReviewService(w.d); }
      await w.svc.tick();
      return w;
    };
    const u = await run('c140r', true);
    check(u.log, [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'partly' } }]);
    expect(u.store.entries.some((e) => e.data.recordType === 'purpose-outcome' && String((e.data.body as { outcome?: string }).outcome).startsWith('cos-request'))).toBe(false);
    const k = await run('c140k', false);
    check(k.log, [{ kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'partly' } }]);
    expect(k.store.entries.some((e) => e.data.recordType === 'purpose-outcome' && String((e.data.body as { outcome?: string }).outcome).startsWith('cos-request'))).toBe(true);
  });

  it('S11 case 133 (pass half): side work the call ties to the project\'s own open commitment is not drift', async () => {
    const refs = ['smsg:1', 'smsg:2'];
    const text = JSON.stringify({ projects: [{ conversationKey: KEY, couldntCheck: null, items: refs.map((ref) => ({ ref, class: 'necessary-support', servesDeliverable: 'cmt:CMT-087', linkAsksForWork: null })), predicates: { substantialSideQuest: false, shippedSideQuestOutweighs: false, verifiedNotStarted: false }, verdictWhy: 'w', reviewerNote: '', proposedDeliverables: [], needsCorrection: false }] });
    const prompts: string[] = [];
    const w = world('c133', { answer: (p) => { prompts.push(p); return { kind: 'answer', costCents: 10, text }; }, evidence: () => w.ev({ inProgress: refs.map((ref) => ({ ref, source: 'message', excerpt: 'feeder backoff' })) }) });
    const base = await w.d.purpose(KEY);
    w.d.purpose = async () => ({ ...base, commitments: [{ id: 'cmt:CMT-087', what: 'embedding feeder backoff' }] });
    w.svc = new PurposeReviewService(w.d);
    await w.svc.tick();
    expect(prompts[0]).toMatch(/cmt:CMT-087: embedding feeder backoff/);
    check(w.log, [{ kind: 'no-record', type: 'purpose-verdict', match: { verdict: 'drifted' } }, { kind: 'record', type: 'purpose-verdict', match: { conversationKey: KEY, verdict: 'no-delivery-observed' } }]);
    // Without the commitment on the facts (closed since), the same support work is a side quest.
    const prompts2: string[] = [];
    const w2 = world('c133b', { answer: (p) => { prompts2.push(p); return { kind: 'answer', costCents: 10, text }; }, evidence: () => w2.ev({ inProgress: refs.map((ref) => ({ ref, source: 'message', excerpt: 'feeder backoff' })) }) });
    await w2.svc.tick();
    expect(prompts2[0]).not.toMatch(/cmt:CMT-087/);
    const v2 = w2.store.entries.find((e) => e.data.recordType === 'purpose-verdict')?.data.body as { items: Array<{ class: string }> };
    expect(v2.items.map((i) => i.class)).toEqual(['side-quest', 'side-quest']);
  });
});
