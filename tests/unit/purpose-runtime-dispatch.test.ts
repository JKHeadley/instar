/**
 * Project Momentum S11: request ids, the pool-growth gate wired into the pass, the dispatch re-checks, the folded pass,
 * Instar's own PR opener (docs/specs/project-momentum-s11-purpose-review.md §5, §6, §7, §8, §1).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mintPurposeRequestId, projectPurposeRequestId, purposeReviewHub } from '../../src/server/purposeReviewRuntime.js';
import { startPurposeReviewRuntime, requesterOfRequestId, meteredAsk } from '../../src/server/purposeReviewServiceRuntime.js';
import { LlmQueueAdmissionError } from '../../src/monitoring/LlmQueue.js';
import { PURPOSE_REVIEW_CAPABILITY, poolPosture, readPurposeReviewConfig } from '../../src/core/PurposeReviewRecords.js';
import { PurposeReviewService, type PurposeReviewServiceDeps, type PurposeFacts, type ProjectEvidence } from '../../src/core/PurposeReviewService.js';
import { ReplayStore, satisfies, type ReplayLogLine } from '../../src/core/MomentumReplay.js';
import { zonedInstant } from '../../src/core/PurposeSchedule.js';
import { openPrWithLink, withProjectLine } from '../../src/commands/devOpenPr.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
const stops: Array<() => void> = [];
afterEach(() => { for (const s of stops.splice(0)) s(); purposeReviewHub.resetForTests(); });

describe('S11 request ids (§5 Request ids)', () => {
  it('the minting path names the requester: owner req-, Chief of Staff cos-, Momentum momentum-, another project prj-', () => {
    expect(requesterOfRequestId('req-1')).toBe('owner');
    expect(requesterOfRequestId(mintPurposeRequestId('please route the test line', 'k1'))).toBe('chief-of-staff');
    expect(requesterOfRequestId(mintPurposeRequestId('[Project Momentum] wake', 'k2'))).toBe('momentum');
    expect(requesterOfRequestId(projectPurposeRequestId('telegram:42', 'm9'))).toEqual({ project: 'telegram:42' });
    expect(requesterOfRequestId(null)).toBeNull();
    expect(requesterOfRequestId('something-else')).toBeNull();
  });
  it('the Chief of Staff inject path and the session-to-session intake record the id (source pins)', () => {
    const server = read('src/commands/server.ts');
    expect(server).toContain('requestId: mintPurposeRequestId(text ?? \'\', idempotencyKey)');
    expect(server).toContain('projectPurposeRequestId(`telegram:${fromTopic}`, messageId)');
  });
});

describe('S11 the pass runs inside the Momentum lease-holder pass (§1)', () => {
  it('the review tick is a pass entry; the per-machine timer keeps only worktree readings and custody', () => {
    expect(read('src/server/projectMomentumRuntime.ts')).toContain("_pmPassEntries.push({ name: 'purpose-review', run: () => purpose.service.tick() });");
    expect(read('src/server/projectMomentumCaptureRuntime.ts')).toContain('for (const entry of d.passEntries?.() ?? [])');
    const rt = read('src/server/purposeReviewServiceRuntime.ts');
    const timer = rt.slice(rt.indexOf('const tick = setInterval('), rt.indexOf('tick.unref?.()'));
    expect(timer).not.toContain('service.tick()');
    expect(timer).toContain('readWorktrees(false)');
    expect(timer).toContain('custodyPass()');
  });
});

function startRuntime(o: { machines: string[]; self?: string; entries?: MomentumUnionEntry[] }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's11-growth-'));
  const entries: MomentumUnionEntry[] = o.entries ?? [];
  let seq = 0;
  const self = o.self ?? 'm-studio';
  const emitter = { emit: (_s: string, _k: string, build: (h: unknown, origin: string) => Record<string, unknown> | null) => { const data = build({ physical: Date.now() + ++seq, logical: 0, node: self }, self); if (!data) return { outcome: 'dropped:invalid' }; entries.push({ origin: self, data } as MomentumUnionEntry); return { outcome: 'emitted' }; } };
  const rt = startPurposeReviewRuntime({
    union: () => ({ complete: true, entries }), stateDir: dir, projectDir: dir, selfMachineId: self, repo: 'o/r',
    config: { timezone: 'America/Los_Angeles', projectMomentum: { enabled: true, purposeReview: { builtin: { enabled: true } } } },
    liveConfig: { get: <T,>(_p: string, f: T) => f }, momentumEnabled: () => true, holdsLease: () => true, emitter: emitter as never,
    poolAdverts: () => ({ machines: o.machines.map((m) => ({ machineId: m, stateSyncReceive: { [PURPOSE_REVIEW_CAPABILITY]: true } })), selfAdvertises: true }),
    gateFor: () => true, model: null, gh: null, cosLoop: () => null, topicMemory: undefined, subscribeStop: null, stallStanding: () => false, scrub: (t) => t,
    server: {
      identity: () => ({ registryPath: path.join(dir, 'no-git', 'registry.json'), getSigningPublicKeyPem: () => null, getActiveMachines: () => o.machines.map((machineId) => ({ machineId })) }),
      lease: () => ({ holdsLease: () => true, currentEpoch: () => 7, currentLease: () => ({ holder: self, epoch: 7 }), hasNoSharedMedium: () => true }),
    },
  });
  stops.push(rt.stop);
  return { rt, entries };
}
const poolKinds = (entries: MomentumUnionEntry[]) => entries.filter((e) => (e.data.body as { kind?: string })?.kind === 'purpose-pool').map((e) => (e.data.body as { size: string; machineId: string }));

describe('S11 the pool-growth gate in the pass (§7 When the pool size changes)', () => {
  it('S11 case 127 (runtime half): a pool of one records purpose-pool one; on growth it records several and holds slots until the copy lands', async () => {
    const one = startRuntime({ machines: ['m-studio'] });
    await one.rt.service.tick();
    expect(poolKinds(one.entries)).toEqual([expect.objectContaining({ size: 'one', machineId: 'm-studio' })]);
    // The same machine pairs a second one; with no shared git medium its local finals cannot be copied, so no slot runs.
    const grown = startRuntime({ machines: ['m-studio', 'm-laptop'], entries: [...one.entries] });
    expect(await grown.rt.service.tick()).toBe('held:copy-push-stuck');
    expect(poolKinds(grown.entries).map((p) => p.size)).toEqual(['one', 'several']);
    expect(grown.rt.coverage()).toMatchObject({ stuckPushReason: 'no shared git medium' });
  });
  it('S11 case 98 and case 131 (away half): a former single machine that went away leaves its unmarked days unknown, and later slots run', async () => {
    const mk = (origin: string, data: Record<string, unknown>): MomentumUnionEntry => ({ origin, data: { op: 'put', hlc: { physical: 1, logical: 0, node: origin }, recordKey: `${String(data.recordType)}:${Math.random()}`, ...data } });
    const seeded: MomentumUnionEntry[] = [
      mk('m-old', { recordType: 'momentum-state', writerRole: 'server', conversationKey: 'momentum:agent', body: { kind: 'purpose-pool', size: 'one', effectiveFrom: 1, machineId: 'm-old' } }),
      mk('m-old', { recordType: 'purpose-slot', writerRole: 'server', conversationKey: 'momentum:purpose', body: { slotId: 'daily-20261128', kind: 'daily', scheduledAt: 10, windowStart: 0, windowEnd: 10, timezone: 'America/Los_Angeles', leaseEpoch: 3, state: 'complete', folderDate: '20261128', at: 11 } }),
      mk('m-new', { recordType: 'machine-away', writerRole: 'server', conversationKey: 'momentum:agent', body: { machineId: 'm-old', firstFailedAt: 1, at: 2 } }),
    ];
    const { rt, entries } = startRuntime({ machines: ['m-old', 'm-new'], self: 'm-new', entries: seeded });
    expect(await rt.service.tick()).not.toMatch(/^held:/);
    const unknown = entries.filter((e) => e.data.recordType === 'purpose-slot' && (e.data.body as { state?: string }).state === 'unknown');
    expect(unknown.map((e) => (e.data.body as { slotId: string; unknownReason: string }))).toEqual([expect.objectContaining({ slotId: 'daily-20261128', unknownReason: 'unreplicated-local-final' })]);
  });
});

describe('S11 dispatch re-checks (§4, §8)', () => {
  const LA = 'America/Los_Angeles';
  const KEY = 'telegram:150870';
  function world(recheck: () => PurposeFacts) {
    const log: ReplayLogLine[] = [];
    const store = new ReplayStore(() => zonedInstant(2026, 11, 29, '21:05', LA), (l) => log.push({ caseId: 'rc', ...l }));
    const facts: PurposeFacts = { couldntCheck: null, recordRef: 'a'.repeat(64), revision: 1, direction: [{ messageId: '1', text: 'ship it', verified: true, access: { kind: 'all-bearers' } }], deliverables: [], access: { kind: 'all-bearers', sources: [KEY] } };
    let calls = 0;
    const ev: ProjectEvidence = { couldntCheck: null, shipped: [], inProgress: [{ ref: 'msg:1', source: 'message', excerpt: 'routing' }], earlierContext: [], truncations: [], coverage: {}, lifecycle: 'active', baseline: { prs: [], worktrees: [] }, inputChars: 100 };
    const d: PurposeReviewServiceDeps = {
      config: () => readPurposeReviewConfig({ projectMomentum: { purposeReview: { builtin: { enabled: true, mode: 'dispatch' } } } }),
      momentumEnabled: () => true, gateOpen: () => true, holdsLease: () => true, leaseEpoch: () => 7, committedOwnEpoch: () => true, selfMachineId: 'm',
      readUnion: () => ({ complete: true, entries: store.entries }), write: (r) => store.write(r.type, 'server', r.conversationKey, r.keyParts, r.body),
      pool: () => poolPosture(1, { hasNoSharedMedium: true, pushesOn: false }), configuredZone: () => LA,
      registry: () => [{ conversationKey: KEY, title: 't', lifecycle: 'active', priority: 'normal' }], hasNewEvidence: () => true,
      evidence: async () => ev, purpose: async () => (calls++ === 0 ? facts : recheck()),
      ask: async () => ({ kind: 'answer', costCents: 10, text: JSON.stringify({ projects: [{ conversationKey: KEY, couldntCheck: null, items: [{ ref: 'msg:1', class: 'side-quest' }], predicates: { substantialSideQuest: true, shippedSideQuestOutweighs: false, verifiedNotStarted: false }, verdictWhy: 'w', reviewerNote: '', proposedDeliverables: [], needsCorrection: false }] }) }),
      stallStanding: () => false, growthBlocked: () => null,
      sendBrief: async () => { log.push({ caseId: 'rc', at: 0, kind: 'action', type: 'brief-sent', body: {} }); return { state: 'accepted' }; },
    };
    return { log, svc: new PurposeReviewService(d), facts };
  }
  it('S11 case 27: an owner message withdrawing a direction between proposal and dispatch rebuilds the record and stops the brief', async () => {
    const w = world(() => ({ ...w.facts, revision: 2 }));
    await w.svc.tick();
    expect(satisfies(w.log, { kind: 'record', type: 'purpose-brief', match: { state: 'superseded', reason: 'direction-revision' } })).toBe(true);
    expect(satisfies(w.log, { kind: 'no-action', type: 'brief-sent' })).toBe(true);
  });
  it('S11 case 74: a brief whose dispatch re-checks cannot finish within the budget is held-budget and not sent', async () => {
    const w = world(() => ({ ...w.facts, couldntCheck: 'budget' }));
    await w.svc.tick();
    expect(satisfies(w.log, { kind: 'record', type: 'purpose-brief', match: { state: 'held-budget' } })).toBe(true);
    expect(satisfies(w.log, { kind: 'no-action', type: 'brief-sent' })).toBe(true);
  });
  it('unchanged direction: the brief goes out through the sender', async () => {
    const w = world(() => w.facts);
    await w.svc.tick();
    expect(satisfies(w.log, { kind: 'action', type: 'brief-sent' })).toBe(true);
  });
});

describe('S11 Instar\'s own PR opener (§6 Openers)', () => {
  it('reads before the push, adds the Project: line, then records the link; a failed link never blocks the PR', async () => {
    const order: string[] = [];
    const d = {
      post: async (p: string) => { order.push(p.endsWith('pre-push-reading') ? 'reading' : 'link'); return { status: p.endsWith('pr-link') ? 503 : 200, body: {} }; },
      run: (cmd: 'git' | 'gh', args: string[]) => { order.push(`${cmd} ${args[0]}`); if (cmd === 'gh') return 'https://github.com/o/r/pull/4130\n'; return args[0] === 'rev-parse' ? 'abcdef1234567\n' : ''; },
      log: () => undefined,
    };
    const r = await openPrWithLink({ projectKey: 'telegram:1', projectName: 'Project Momentum', title: 't', body: 'b', base: 'main' }, d);
    expect(order).toEqual(['reading', 'git push', 'git rev-parse', 'gh pr', 'link']);
    expect(r).toEqual({ pr: 4130, linked: false, reading: true });
    expect(withProjectLine('body', 'Project Momentum')).toBe('Project: Project Momentum\n\nbody');
    expect(withProjectLine('Project: X\nbody', 'Y')).toBe('Project: X\nbody');
  });
});

describe('S11 owner surfaces reach the documents feature', () => {
  it('the hub refuses a document when the documents feature is not running here, and AgentServer registers it', () => {
    expect(purposeReviewHub.publishDoc({ title: 't', markdown: 'm', primary: 'telegram:1' })).toEqual({ ok: false });
    expect(read('src/server/AgentServer.ts')).toContain('purposeReviewHub.register({ publishDoc:');
  });
});


describe('S11 meteredAsk (§12)', () => {
  const ledger = (cost?: { costCents: number | null; overrunCents?: number }) => ({
    runCall: async <T,>(_c: unknown, call: () => Promise<{ result: T; costCents: number | null }>) => {
      const r = await call();
      return { kind: 'ran' as const, result: r.result, costCents: r.costCents, overrunCents: cost?.overrunCents ?? 0 };
    },
  });
  it('a rate refusal stops only its own call; a budget refusal reads as budget; never a throw', async () => {
    const rate = await meteredAsk(ledger() as never, async () => { throw new LlmQueueAdmissionError('component-budget', 'x', 'rate'); }, 'purpose-daily', 'p', 10);
    expect(rate).toMatchObject({ kind: 'refused', why: 'rate' });
    const lane = await meteredAsk(ledger() as never, async () => { throw new LlmQueueAdmissionError('lane-reserve', 'x'); }, 'purpose-daily', 'p', 10);
    expect(lane).toMatchObject({ kind: 'refused', why: 'rate' });
    const budget = await meteredAsk(ledger() as never, async () => { throw new LlmQueueAdmissionError('component-budget', 'x', 'budget'); }, 'purpose-daily', 'p', 10);
    expect(budget).toMatchObject({ kind: 'refused', why: 'budget' });
    const cap = await meteredAsk(ledger() as never, async () => { throw new LlmQueueAdmissionError('daily-spend-cap', 'x'); }, 'purpose-daily', 'p', 10);
    expect(cap).toMatchObject({ kind: 'refused', why: 'budget' });
    const other = await meteredAsk(ledger() as never, async () => { throw new Error('provider down'); }, 'purpose-daily', 'p', 10);
    expect(other).toMatchObject({ kind: 'refused', why: 'error' });
  });
  it('the real cost and any overrun ride on the answer (the pass records the overrun on the slot)', async () => {
    const a = await meteredAsk(ledger({ costCents: 34, overrunCents: 4 }) as never, async () => ({ text: '{}', costCents: 34 }), 'purpose-daily', 'p', 15);
    expect(a).toMatchObject({ kind: 'answer', costCents: 34, overrunCents: 4 });
    expect(read('src/core/PurposeReviewService.ts')).toContain('...(overrun > 0 ? { overrunCents: overrun } : {})');
  });
});
