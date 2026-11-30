/**
 * Project Momentum S11 wiring integrity (docs/specs/project-momentum-s11-purpose-review.md; Testing Integrity Standard):
 * the hub's safe defaults, the runtime filling every seam with real implementations (never no-ops), and the source pins
 * that keep server.ts main() and the reader's two consumers wired.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { purposeReviewHub, purposeDispatchDir } from '../../src/server/purposeReviewRuntime.js';
import { startPurposeReviewRuntime } from '../../src/server/purposeReviewServiceRuntime.js';
import { PURPOSE_REVIEW_CAPABILITY } from '../../src/core/PurposeReviewRecords.js';
import { chooseVerdict } from '../../src/core/PurposeVerdict.js';
import type { PurposeFacts } from '../../src/core/PurposeReviewService.js';
import { isNotificationCategory } from '../../src/messaging/notificationCategories.js';
import type { PurposeReview } from '../../src/core/MomentumPurposeReview.js';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
const review = (): PurposeReview => ({ folder: 'alignment-20261129', reviewedAt: 1, results: new Map([['telegram:1', { conversationKey: 'telegram:1', id: 'p', rating: 'drifting', verdict: 'drifted', nextDeliverable: null, source: 'alignment-20261129/p.json', reviewedAt: 1 }]]) });
const stops: Array<() => void> = [];
afterEach(() => { for (const s of stops.splice(0)) s(); purposeReviewHub.resetForTests(); });

describe('S11 hub defaults (before the runtime starts)', () => {
  it('the gate is closed and every mesh command is refused', async () => {
    expect(purposeReviewHub.gateOpen()).toBe(false);
    const h = purposeReviewHub.meshHandlers();
    for (const t of ['purposeBrief', 'purposeBriefCurrent', 'purposeSpendHeld'] as const) {
      expect(await h[t]!({ type: t } as never, 'm2', {} as never)).toEqual({ ok: false, reason: 'purpose-review-off' });
    }
  });
  it('the access filter withholds every rating from S11\'s own dispatch folder and passes any other folder', () => {
    const stateDir = '/tmp/agent/.instar';
    expect(purposeReviewHub.accessFilter(review(), purposeDispatchDir(stateDir), stateDir)!.results.size).toBe(0);
    expect(purposeReviewHub.accessFilter(review(), '/elsewhere/prototype-reviews', stateDir)!.results.size).toBe(1);
    expect(purposeReviewHub.accessFilter(null, null, stateDir)).toBeNull();
  });
  it('nothing is stamped before the runtime registers the reply link', () => {
    expect(purposeReviewHub.replyLink()).toBeNull();
  });
});

describe('S11 runtime fills every seam', () => {
  function start(gateOpen: boolean, extra: Partial<Parameters<typeof startPurposeReviewRuntime>[0]> = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's11-wiring-'));
    const rt = startPurposeReviewRuntime({
      union: () => ({ complete: true, entries: [] }), stateDir: dir, projectDir: dir, selfMachineId: 'm-studio', repo: 'o/r', config: { projectMomentum: { enabled: true, purposeReview: { builtin: { enabled: true } } } },
      liveConfig: { get: <T,>(_p: string, f: T) => f }, momentumEnabled: () => true, holdsLease: () => true, emitter: undefined,
      poolAdverts: () => ({ machines: [{ machineId: 'm-studio', stateSyncReceive: { [PURPOSE_REVIEW_CAPABILITY]: true } }], selfAdvertises: gateOpen }),
      gateFor: (ad) => ad.selfAdvertises, model: null, gh: null, cosLoop: () => null, topicMemory: undefined, subscribeStop: null, stallStanding: () => false, scrub: (t) => t,
      ...extra,
    });
    stops.push(rt.stop);
    return { rt, dir };
  }
  it('registers the gate, the dispatch folder, the three handlers and the reply link', async () => {
    const { rt, dir } = start(true);
    expect(purposeReviewHub.gateOpen()).toBe(true);
    expect(purposeReviewHub.replyLink()).not.toBeNull();
    const h = purposeReviewHub.meshHandlers();
    // A real handler answers (a malformed brief is refused by the intake itself, not by the hub's default).
    expect(await h.purposeBrief!({ type: 'purposeBrief' } as never, 'm2', {} as never)).not.toEqual({ ok: false, reason: 'purpose-review-off' });
    expect(await h.purposeSpendHeld!({ type: 'purposeSpendHeld', day: '2026-11-29', blockIds: ['b'] } as never, 'm2', {} as never)).toEqual({ held: false, missing: ['b'] });
    expect(purposeReviewHub.accessFilter(review(), purposeDispatchDir(dir), dir)!.results.size).toBe(0); // file not held here: withheld
    expect(rt.coverage()).toMatchObject({ enabled: true, configuredMode: 'observe', effectiveMode: 'observe', uninstrumentedReplyPaths: ['threadline'] });
    // S11's own delivery files, never the shared inbound delivery store.
    expect(fs.existsSync(path.join(dir, 'purpose-delivery.db'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'purpose-custody.db'))).toBe(true);
  });
  it('with the gate closed no store is opened and nothing is reconciled (the intake opens lazily)', async () => {
    const { rt, dir } = start(false);
    await purposeReviewHub.meshHandlers().purposeBrief!({ type: 'purposeBrief' } as never, 'm2', {} as never);
    await rt.service.tick();
    expect(fs.existsSync(path.join(dir, 'purpose-delivery.db'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'purpose-custody.db'))).toBe(false);
  });
  it('a result file\'s verdict reference names its slot and its project', () => {
    const rt = read('src/server/purposeReviewServiceRuntime.ts');
    expect(rt).toContain("verdictRef: `${String(v.slotId)}|${key}`");
    expect(rt).toContain("x.data.conversationKey === key && (x.data.body as { slotId?: unknown })?.slotId === slotId");
  });
  it('the dispatch mode comes from the replicated cutover record, never the per-machine config key', () => {
    const rt = read('src/server/purposeReviewServiceRuntime.ts');
    expect(rt).toContain("cutoverMode(a.union().entries) === 'builtin' ? 'dispatch' : 'observe'");
    expect(rt).toContain('config: () => ({ ...cfg(), mode: modeNow() })');
    expect(read('src/server/purposeReviewRoutes.ts')).toContain("op('/work/projects/momentum/purpose/rollback', (ops, b) => ops.rollback(b), { ungated: true });");
  });
  it('case 140: an unreadable, throwing or unwired commitment reader reaches the verdict as unknown, never as an empty list', async () => {
    // The facts the pass hands the verdict come from the runtime's own purpose seam (PurposeReviewService deps.purpose).
    const factsVia = async (extra: Partial<Parameters<typeof startPurposeReviewRuntime>[0]>): Promise<PurposeFacts> => {
      const { rt } = start(true, extra);
      return (rt.service as unknown as { d: { purpose: (k: string) => Promise<PurposeFacts> } }).d.purpose('telegram:141868');
    };
    const judge = (f: PurposeFacts) => chooseVerdict({ couldntCheck: null, lifecycle: 'active', items: [{ ref: 'smsg:1', kind: 'in-progress', source: 'message', class: 'side-quest' }], predicates: { substantialSideQuest: true, shippedSideQuestOutweighs: false, verifiedNotStarted: false }, commitmentsUnknown: f.commitmentsUnknown }, new Set(), new Set((f.commitments ?? []).map((x) => x.id)));
    const nulled = await factsVia({ commitments: () => null });
    expect(nulled.commitmentsUnknown).toBe('commitment tracker unreadable');
    expect(nulled).not.toHaveProperty('commitments');
    const thrown = await factsVia({ commitments: () => { throw new Error('tracker file locked sk-live-123'); }, scrub: (t) => t.replace(/sk-live-\S+/, '[secret]') });
    expect(thrown.commitmentsUnknown).toBe('commitment tracker threw: tracker file locked [secret]');
    const unwired = await factsVia({});
    expect(unwired.commitmentsUnknown).toBe('commitment tracker not wired on this machine');
    for (const f of [nulled, thrown, unwired]) {
      const o = judge(f);
      expect(o.verdict).toBe('couldnt-check');
      expect(o.held).toContain('commitments-unknown');
    }
    // A readable, empty tracker is a real empty list: no marker, and the same side work is drifted.
    const empty = await factsVia({ commitments: () => [] });
    expect(empty.commitmentsUnknown).toBeUndefined();
    expect(empty.commitments).toEqual([]);
    expect(judge(empty).verdict).toBe('drifted');
  });
  it('with the gate closed the handlers refuse and nothing is due', async () => {
    const { rt } = start(false);
    expect(purposeReviewHub.gateOpen()).toBe(false);
    expect(await rt.service.tick()).toBe('off');
    expect(await purposeReviewHub.meshHandlers().purposeSpendHeld!({ type: 'purposeSpendHeld', day: 'd', blockIds: ['b'] } as never, 'm2', {} as never)).toEqual({ held: false, missing: [] });
  });
});

describe('S11 source pins', () => {
  const server = read('src/commands/server.ts');
  it('server.ts reaches S11 only through the hub, and nothing S11 sits inside the state-sync IIFE', () => {
    expect(server).toContain('...purposeReviewHub.meshHandlers(),');
    expect(server).toContain('purposeReviewHub.setSend(');
    expect(server).toContain('out.projectMomentumPurposeReview = true');
    const start = server.indexOf('const _stateSyncStoresResolvedBeforeMomentum');
    const end = server.indexOf('withProjectMomentumStore(_stateSyncStoresResolvedBeforeMomentum');
    expect(start).toBeGreaterThan(0);
    expect(server.slice(start, end)).not.toMatch(/purpose/i);
  });
  it('both consumers of the reader call the use-time access filter', () => {
    expect(read('src/server/routes.ts')).toContain('purposeReviewAccess: (review) => purposeReviewHub.accessFilter(review, purposeReviewDirOf(ctx), ctx.config.stateDir)');
    expect(read('src/server/projectMomentumStopgapRoutes.ts')).toContain('review = d.purposeReviewAccess(review)');
    expect(read('src/core/MomentumPrioritySuggestionService.ts')).toContain('this.d.accessFilter(review)');
    expect(read('src/server/projectMomentumRuntime.ts')).toContain('accessFilter: (r) => purposeReviewHub.accessFilter(');
  });
  it('the write route gates purposeDeliverableId and the purpose routes are mounted', () => {
    const routes = read('src/server/routes.ts');
    expect(routes).toContain('purposeGateOpen: () => purposeReviewHub.gateOpen()');
    expect(routes).toContain('mountPurposeReviewRoutes(router, {');
  });
  it('migration, category, ladder and awareness are in place', () => {
    expect(read('src/core/PostUpdateMigrator.ts')).toContain("purposeReview: { builtin: { mode: 'observe' }, llm: { maxDailyCents: 500 } }");
    expect(read('src/core/PostUpdateMigrator.ts')).not.toMatch(/purposeReview:\s*\{[^}]*dir:/);
    expect(isNotificationCategory('purpose-review')).toBe(true);
    const ladders = JSON.parse(read('src/data/feature-ladders.json')) as { entries: Array<{ id: string; flag: { path: string } }> };
    expect(ladders.entries.find((e) => e.id === 'projectMomentum.purposeReview')?.flag.path).toBe('projectMomentum.purposeReview.builtin.enabled');
    expect(ladders.entries.some((e) => e.id === 'projectMomentum')).toBe(true); // the spec's ladder line
    expect(read('src/data/awareness/project-momentum-purpose-review.md')).toMatch(/^---\ntitle: Daily purpose review\n---/);
  });
});

describe('S11 amendment after PR review: the four asks are wired into the real pass', () => {
  const rt = read('src/server/purposeReviewServiceRuntime.ts');
  it('ask 1: open pull requests, session messages and app-bound topic posts are real reads, never a constant empty list', () => {
    expect(rt).not.toContain('openPrs: () => []');
    expect(rt).toContain('openPrs: () => open');
    expect(rt).toContain('read: (pr) => readOpenPrCommits(purposeWorktreeGit, a.projectDir, pr)');
    expect(rt).toContain('sessionMessages: () => sessionMsgs');
    expect(rt).toContain("if (t === null) return { unknown: ");
    expect(rt).toContain("readStoreWindow(storeDir, w, storeFs)");
    expect(rt).toContain('ownerMachine: ownerMachineOf(key), selfMachine: a.selfMachineId');
  });
  it('ask 2: the project\'s open commitments come from the commitment tracker onto its facts', () => {
    expect(read('src/server/projectMomentumRuntime.ts')).toContain('commitments: (key) => projectCommitments(d.commitmentTracker.getActive(), key, Date.now()');
    expect(rt).toContain('return withOpenCommitments(facts, commitmentsOf(key));');
    expect(rt).toContain('facts: withoutCommitments(facts)');
    expect(read('src/core/PurposeReviewService.ts')).toContain("new Set((p.facts.commitments ?? []).map((x) => x.id))");
  });
  it('ask 3: the session reach reaches the verdict', () => {
    expect(rt).toContain('sessionReach: reachOf,');
    expect(read('src/core/PurposeReviewService.ts')).toContain('sessionReach: p.ev.sessionReach, unknownSources: p.ev.unknownSources');
  });
  it('ask 4: the comparison runs as a pass extension and the cutover reads the verdict folder', () => {
    expect(rt).toContain('prototypeComparisonExtension({ reader: () => prototypeReader()');
    expect(rt).toContain('prototypeVerdictsDir: c.dir, prototypeVerdictsRequired: c.required, prototypeComparisonWaived: c.waived');
    expect(rt).toContain("'projectMomentum.purposeReview.prototypeComparison'");
    expect(rt).toContain("String(OPEN_PR_LIST_LIMIT)");
    expect(rt).toContain('graduation: graduationEvidence(a.union().entries)');
  });
});
