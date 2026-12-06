/**
 * Project Momentum S11 runtime (docs/specs/project-momentum-s11-purpose-review.md): builds the purpose review on Momentum's
 * own union read, queue and outbox, and fills the hub (purposeReviewRuntime.ts) so server.ts main() needs no new
 * statements for it. Called from startProjectMomentumRuntime whenever Project Momentum is on. Everything re-reads its
 * switches live: the gate, the flag and the mode, so turning the flag off stops every slot, call, write and send at the
 * next tick, while the use-time access filter keeps running (it is keyed on the configured dir, §7, F20).
 */
// RULE 3: EXEMPT — the only stdout it parses is GitHub's documented `gh pr list --json <fields>` output (merged pull
// requests in a window, and open pull requests' numbers and head commits) and git's own plumbing output through the
// read-only worktree runner; it infers no agent-framework or provider state, and any non-zero exit or unparseable output
// is a failed read ("evidence reader failed": the project is couldn't-check), never a state.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import type { MeshCommand } from '../core/MeshRpc.js';
import { momentumDegradationReporter } from '../core/momentumDegradationReporter.js';
import {
  readPurposeReviewConfig, gatedPurposeWrite, effectiveEpoch, purposeRecordKey, poolPosture, effectiveMode, isPurposeRecordType, PURPOSE_AGENT_KEY, PURPOSE_COMPONENTS,
  type PurposeComponent, type PoolPosture,
} from '../core/PurposeReviewRecords.js';
import { PROJECT_MOMENTUM_STORE_KEY, MOMENTUM_SPEND_KEY, MOMENTUM_AGENT_KEY, buildMomentumRecordData, momentumRecordKey, type MomentumRecordType } from '../core/ProjectMomentumRecords.js';
import { PurposeReviewService, type PurposeWrite, type ModelResult, type PurposeFacts } from '../core/PurposeReviewService.js';
import { PurposeSpendLedger, purposeSpendHeldHandler } from '../core/PurposeSpend.js';
import { LlmQueueAdmissionError } from '../monitoring/LlmQueue.js';
import { guardChildStdin } from '../core/pipeErrorGuard.js';
import { isSecretPlaceholder } from '../core/SecretMigrator.js';
import { buildPurposeRecord, type CandidateMessage } from '../core/PurposeRecordBuilder.js';
import { poolSearchCandidates, type PoolSearchAnswer } from '../core/PurposePoolHistory.js';
import { gatherEvidence, readingsFromUnion, linksFromUnion, type SourceRead, type SessionMessage } from '../core/PurposeEvidence.js';
import { readOpenPrList, openPrEvidence, readOpenPrCommits, OpenPrCommitCache, OPEN_PR_LIST_LIMIT, type OpenPrList } from '../core/PurposeOpenPrs.js';
import { readStoreWindow, projectSessionMessageRead, type StoreSnapshot } from '../core/PurposeSessionMessages.js';
import { prototypeComparisonExtension, graduationEvidence, resolvePrototypeComparison, type PrototypeReader } from '../core/PurposePrototypeComparison.js';
import type { SessionReach } from '../core/PurposeVerdict.js';
import { withOpenCommitments, withoutCommitments, type CommitmentsRead } from '../core/PurposeCommitments.js';
import { purposeReviewAccessFilter, type PurposeAccess } from '../core/PurposeReviewAccessFilter.js';
import { PurposeDeliveryRows, PurposeCustody } from '../core/PurposeDeliveryStore.js';
import { PurposeBriefIntake, PurposeBriefSender, purposeBriefHandler, purposeBriefCurrentHandler, createAskCurrent, type BriefCurrentFacts } from '../core/PurposeBriefIntake.js';
import { quoteMatches } from '../core/PurposeQuote.js';
import type { BriefState } from '../core/PurposeReviewRecords.js';
import { createGitFinalsRepo, LocalFinalsStore, writeFinal, acceptedCandidateDeepening, signCandidate, finalMarkerBody, copyLocalFinalsToShared, growthGate, localCopyPath, type FinalsRepo } from '../core/PurposeSlotFinality.js';
import { renderFolder, publishFolder, purposeObserveDirFor, purposeDispatchDirFor, type RenderProject } from '../core/PurposeResultRenderer.js';
import { readMachineWorktrees, type WorktreeInput } from '../core/PurposeWorktreeReader.js';
import { lastOccurrence, nextOccurrence, type RegistryProject } from '../core/PurposeSchedule.js';
import { startPurposeReplyLink } from './purposeReplyLinkRuntime.js';
import { purposeReviewHub } from './purposeReviewRuntime.js';
import type { CreditState } from '../core/PurposePrCredit.js';
import type { PurposeExtension } from '../core/PurposeReviewService.js';
import { createTreeCheck, acceptMismatch, reraiseMismatch, suspendedNodes as treeSuspended } from '../core/PurposeTreeCheck.js';
import { createDeliverableReasks, proposedDeliverables, confirmedDeliverable, deliverableState, realWaitCovers } from '../core/PurposeDeliverables.js';
import { ownerApprovedPlanItems } from '../core/PurposePlanApproval.js';
import { ownerDocumentExtension } from '../core/PurposeOwnerDocument.js';
import { outcomesExtension } from '../core/PurposeOutcomes.js';
import { selfReviewExtension } from '../core/PurposeSelfReview.js';
import { standingProjectExtension, resolveStandingProject, standingOmission } from '../core/PurposeStandingProject.js';
import { closePolicyCardExtension, heldDecisionExtension } from '../core/PurposeOwnerDecisionCard.js';
import { attributionJobExtension, recordAdjudication, attributionSummary, type AssignmentDetails } from '../core/PurposeAttributionJob.js';
import { runCutover, runRollback, cutoverMode } from '../core/PurposeCutover.js';
import { ownerAskVolume } from '../core/PurposeOwnerAskMetric.js';
import { buildBrief, briefIdFor } from '../core/PurposeBrief.js';
import { treeCheckCardOps } from './purposeTreeCheckCards.js';
import { priorityCardOps } from './momentumPriorityCard.js';
import { activeUsageLimitWatch } from '../core/UsageLimitWatch.js';
import { sign as signEd25519, verify as verifyEd25519 } from '../core/MachineIdentity.js';
import { tailShowsMenu } from '../core/claudeReadinessProbe.js';
import { resolveFrameworkTranscriptPath } from '../core/FrameworkSessionStore.js';
import { CLAUDE_CODE_FRAMEWORK } from '../core/frameworkFacts.js';
import { matcherSupports } from '../core/PurposeDeliveryMatcher.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

/** What server.ts hands over (through the Momentum runtime deps); every field optional, each feature degrades to off. */
export interface PurposeReviewServerInputs {
  identity?: () => { registryPath: string; getSigningPublicKeyPem(id: string): string | null; getActiveMachines(): Array<{ machineId: string }> } | null;
  lease?: () => { holdsLease(): boolean; currentEpoch(): number; currentLease(): { holder: string; epoch: number } | null; hasNoSharedMedium(): boolean; pullFromPeers?(): Promise<void> } | null;
  signingKeyPem?: () => string;
  sessionManager?: {
    listRunningSessions(): Array<Record<string, unknown> & { tmuxSession: string }>;
    isSessionAlive(name: string): boolean;
    captureOutput(name: string, lines?: number): string | null;
    injectMessage(name: string, text: string, opts?: { firstParty?: { source: string } }): boolean;
    on(event: string, cb: (...a: never[]) => void): unknown;
    off?(event: string, cb: (...a: never[]) => void): unknown;
  };
  isOwnerTelegramUser?: (telegramUserId: number | null) => boolean;
  /** Post an automated notice under the `purpose-review` producer (the feed by default; pushed only if the owner chose). */
  notify?: (topicId: number, text: string) => void;
}

export interface PurposeRuntimeArgs {
  union: () => MomentumUnionRead;
  stateDir: string;
  projectDir: string;
  selfMachineId: string;
  /** The forge repository (`owner/repo`), or null to read it from the project checkout's origin remote. */
  repo: string | null;
  config: unknown;
  liveConfig: { get<T>(path: string, fallback: T): T };
  momentumEnabled: () => boolean;
  holdsLease: () => boolean;
  emitter: { emit(store: string, recordKey: string, build: ReturnType<typeof buildMomentumRecordData>): unknown } | undefined;
  /** Every pool machine's advertised state-sync receive flags, and this machine's own (the capability gate inputs). */
  poolAdverts: () => { machines: ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>; selfAdvertises: boolean };
  gateFor: (adverts: ReturnType<PurposeRuntimeArgs['poolAdverts']>) => boolean;
  /**
   * One metered model call on S11's own queue, under its own component. `costCents` is the real cost worked out from the
   * provider's reported usage, or null when the provider reported none (the reservation then stays counted in full).
   */
  model: ((component: PurposeComponent, prompt: string, estimateCents: number) => Promise<{ text: string; costCents: number | null }>) | null;
  gh: ((args: string[]) => Promise<{ code: number; stdout: string }>) | null;
  cosLoop: () => unknown;
  topicMemory: {
    getRecentMessages(topicId: number, limit: number): Array<{ messageId: number; topicId: number; text: string; fromUser: boolean; timestamp: string; sessionName: string | null; telegramUserId?: number }>;
    search(query: string, opts?: { topicId?: number; limit?: number }): Array<{ text: string; topicId: number; fromUser: boolean; timestamp: string; messageId: number }>;
    isReady(): boolean;
  } | undefined;
  subscribeStop: ((cb: (payload: Record<string, unknown>) => void) => void) | null;
  stallStanding: (key: string) => boolean;
  scrub: (text: string) => string;
  /** Session ownership (SessionOwnershipRegistry.ownerOf): the machine that owns a topic or conversation now. */
  ownerOf?: (sessionKey: string) => string | null;
  /** The Work Board (held-decision, plan-change and close-policy cards), or null when it is off. */
  workBoard?: () => import('../core/WorkBoardService.js').WorkBoardService | null;
  /** §8 Re-asks: hand a project to Momentum's own stall path (an episode the ordinary wake pass handles). */
  handToStall?: (key: string) => { outcome: string };
  /** The live-config writer (LiveConfig.set), used only by the dispatch cutover and its rollback. */
  liveConfigSet?: (dotPath: string, value: unknown) => void;
  /**
   * Amendment ask 2: the open commitments bound to a project's conversation (CommitmentTracker records whose topic or
   * source conversation is the project's), or null when the tracker cannot be read. A null, a throw, or no reader wired
   * all read as unknown (never an empty list): the verdict then never gives `drifted` (`commitments-unknown`).
   */
  commitments?: (conversationKey: string) => Array<{ id: string; what: string }> | null;
  server?: PurposeReviewServerInputs;
  log?: (m: string) => void;
}

const MIN = 60_000;

/** Walk up from a file to the git work tree that holds it (the lease's repository), or null. */
function gitRootOf(file: string): string | null {
  let dir = path.dirname(file);
  for (let i = 0; i < 12; i++) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  return null;
}

/** Requester from a request id's minting path (§5 Request ids): owner intake `req-`, Chief of Staff `cos-`, Momentum `momentum-`, another project's session `prj-<key>-`. */
export function requesterOfRequestId(id: string | null): 'owner' | 'chief-of-staff' | 'momentum' | { project: string } | null {
  if (!id) return null;
  const prj = /^prj-(telegram:\d{1,20}|app:[0-9a-f-]{36})-/.exec(id);
  if (prj) return { project: prj[1] };
  if (id.startsWith('req-')) return 'owner';
  if (id.startsWith('cos-')) return 'chief-of-staff';
  if (id.startsWith('momentum-')) return 'momentum';
  return null;
}

export interface PurposeRuntime {
  service: PurposeReviewService;
  stop: () => void;
  coverage: () => Record<string, unknown>;
  /** §8: nodes whose done judgments the tree check suspends (dispatch mode only; empty in observe mode). */
  suspendedNodes: (conversationKey: string) => ReadonlySet<string>;
  /** This machine's worktree reading: at slot boundaries, and on demand before an opener pushes (prOpener). */
  readWorktrees: (prOpener: boolean, onlySession?: string) => Promise<{ outcome: string }>;
}

/**
 * One purpose-review model call through the spend ledger (§12). It never throws: a queue admission refusal (the provider
 * was never called) settles the reservation at 0 and reads as budget; any other failure leaves the reservation
 * unsettled (counted in full, the provider may have charged) and reads as a model error. Either way the slot finishes
 * with couldn't-check, never left claimed to re-run and re-reserve every pass. The real cost settles the reservation.
 */
/**
 * The worktree reader's git runner (§6): read-only verbs only (rev-parse, rev-list, merge-base, diff-tree, patch-id
 * with stdin), 15 s timeout, 8 MB cap; any failure reads as a failed read (code 1), never as an empty success.
 * Exported so the unit test drives the exact runner the pass uses.
 */
export const purposeWorktreeGit = async (cwd: string, args: string[], input?: string): Promise<{ code: number; stdout: string; timedOut?: boolean }> => {
  const { execFile } = await import('node:child_process');
  return new Promise((res) => {
    // A call killed by the timeout says so (`timedOut`), so a slow read is never mistaken for a missing commit.
    const ch = execFile('git', args, { cwd, timeout: 15_000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => res({ code: err ? 1 : 0, stdout: String(stdout ?? ''), ...(err && (err as { killed?: boolean }).killed ? { timedOut: true } : {}) }));
    guardChildStdin(ch.stdin, 'purpose-worktree-git');
    if (input !== undefined) { ch.stdin?.end(input); }
  });
};

export async function meteredAsk(spend: Pick<PurposeSpendLedger, 'runCall'>, modelFn: PurposeRuntimeArgs['model'], component: PurposeComponent, prompt: string, estimateCents: number): Promise<ModelResult> {
    if (!modelFn) return { kind: 'refused', why: 'error', detail: 'no-intelligence' };
    const model = modelFn;
    // The call never throws out of the spend ledger: a queue admission refusal (the provider was never called) settles
    // the reservation at 0 and reads as budget; any other failure leaves the reservation unsettled (counted in full,
    // the provider may have charged) and reads as a model error. Either way the slot finishes as couldn't-check, never
    // left claimed to re-run and re-reserve every pass.
    type AskResult = { ok: true; text: string } | { ok: false; why: 'budget' | 'rate' | 'error'; detail: string };
    const r = await spend.runCall<AskResult>(component, async () => {
      try {
        const out = await model(component, prompt, estimateCents);
        return { result: { ok: true as const, text: out.text }, costCents: out.costCents };
      } catch (e) {
        // A rate refusal (an hourly limit, or the interactive lane's reserve) clears soon and stops only this call; a
        // budget refusal (the day's cap or component budget) stops the rest of the pass.
        if (e instanceof LlmQueueAdmissionError) {
          const why = e.code === 'daily-spend-cap' || (e.code === 'component-budget' && e.reason !== 'rate') ? 'budget' as const : 'rate' as const;
          return { result: { ok: false as const, why, detail: e.code }, costCents: 0 };
        }
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.model', primary: 'One purpose-review model call', fallback: 'Read the call as a model error (its projects are couldn\'t check)', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: 'The projects in this call get no verdict this slot.' }, component);
        return { result: { ok: false as const, why: 'error' as const, detail: String((e as Error)?.message ?? e).slice(0, 80) }, costCents: null };
      }
    }, Math.max(10, Math.min(30, estimateCents * 2)));
    if (r.kind === 'ran') {
      const res = r.result;
      // §12 / Accepted gaps 4: a charge above the reservation is recorded on the slot record as an overrun.
      if (res.ok) return { kind: 'answer', text: String(res.text ?? ''), costCents: r.costCents ?? estimateCents, overrunCents: r.overrunCents };
      return { kind: 'refused', why: res.why, detail: res.detail };
    }
    return { kind: 'refused', why: r.reason === 'budget' ? 'budget' : r.reason === 'spend-not-replicated' || r.reason === 'stopped' ? 'spend-not-replicated' : 'error', detail: r.reason };
  }

export function startPurposeReviewRuntime(a: PurposeRuntimeArgs): PurposeRuntime {
  const cfg = () => readPurposeReviewConfig({ projectMomentum: { purposeReview: a.liveConfig.get<Record<string, unknown> | undefined>('projectMomentum.purposeReview', undefined) ?? (a.config as { projectMomentum?: { purposeReview?: unknown } })?.projectMomentum?.purposeReview } });
  // §7, F5: the dispatch mode is derived from the replicated cutover record, the same on every machine; the per-machine
  // `builtin.mode` key is written by the cutover for people reading the config, and never decides anything on its own.
  const modeNow = (): 'observe' | 'dispatch' => { try { return cutoverMode(a.union().entries) === 'builtin' ? 'dispatch' : 'observe'; } catch { return 'observe'; } }; // @silent-fallback-ok: an unreadable record is observe mode (sends nothing)
  const gateOpen = () => { try { const c = cfg(); return c.enabled && a.momentumEnabled() && a.gateFor(a.poolAdverts()); } catch { return false; } }; // @silent-fallback-ok: an unreadable gate is closed, so nothing S11 runs
  const lease = () => a.server?.lease?.() ?? null;
  const identity = () => a.server?.identity?.() ?? null;
  // §1 A pool of one with no lease coordinator (a single machine running no multi-machine coordination): this machine
  // is the only possible holder, so it is a pool of one with its own epoch, taken from a local fence that only ever
  // advances (one step per server start), so a restart never reuses an epoch for a different set of records.
  let localEpochValue: number | null = null;
  const localEpoch = (): number => {
    if (localEpochValue !== null) return localEpochValue;
    const f = path.join(a.stateDir, 'purpose-local-epoch.json');
    let prev = 0;
    try { prev = Number((JSON.parse(fs.readFileSync(f, 'utf8')) as { epoch?: unknown }).epoch) || 0; } catch { prev = 0; } // @silent-fallback-ok: no fence yet starts at epoch 1
    localEpochValue = Math.max(1, prev + 1);
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ epoch: localEpochValue, at: Date.now() }), { mode: 0o600 }); } catch (e) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.localEpoch', primary: 'Advance the local epoch fence for a single machine with no lease coordinator', fallback: 'Use the advanced epoch in memory only', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: 'A restart could reuse this epoch; slots finalized under it stay valid (a pool of one has no other writer).' });
    }
    return localEpochValue;
  };
  const epochNow = (): number => { const l = lease(); return l ? l.currentEpoch() : localEpoch(); };
  const holderNow = (): { holder: string; epoch: number } | null => { const l = lease(); if (!l) return { holder: a.selfMachineId, epoch: localEpoch() }; const cur = l.currentLease(); return cur ? { holder: cur.holder, epoch: cur.epoch } : null; };
  const pairedMachines = (): string[] => { try { return identity()?.getActiveMachines().map((m) => m.machineId) ?? [a.selfMachineId]; } catch { return [a.selfMachineId]; } }; // @silent-fallback-ok: an unreadable registry reads as this machine only, which never finalizes a pool of several locally (the git medium is still required below)
  const awayMachines = (): Set<string> => {
    const r = a.union(); const out = new Set<string>();
    for (const e of r.entries) if (e.data.recordType === 'machine-away') { const id = (e.data.body as { machineId?: unknown })?.machineId; if (typeof id === 'string') out.add(id); }
    return out;
  };
  const posture = (): PoolPosture => {
    const l = lease();
    const root = (() => { const id = identity(); return id ? gitRootOf(id.registryPath) : null; })();
    return poolPosture(pairedMachines().length, { hasNoSharedMedium: l ? l.hasNoSharedMedium() : true, pushesOn: !!root });
  };
  // The machine's own Ed25519 key (the same sign/verify the mesh and the lease use).
  const sign = (canonical: string) => signEd25519(canonical, a.server?.signingKeyPem?.() ?? '');
  const verify = (canonical: string, signature: string, machineId: string): boolean => {
    try {
      const pub = identity()?.getSigningPublicKeyPem(machineId);
      return !!pub && verifyEd25519(canonical, signature, pub);
    } catch { return false; } // @silent-fallback-ok: an unverifiable signature is a rejected candidate or answer, never an accepted one
  };
  const emit = (type: MomentumRecordType, conversationKey: string, recordKey: string, body: Record<string, unknown>): { outcome: string } => {
    if (!a.emitter) return { outcome: 'disabled' };
    return a.emitter.emit(PROJECT_MOMENTUM_STORE_KEY, recordKey, buildMomentumRecordData({ type, writerRole: 'server', conversationKey, recordKey, body })) as { outcome: string };
  };
  // §1: with no lease coordinator every S11 record carries `local: true`, so its local-fence epoch is never compared
  // with, or tied against, a lease epoch once the pool gains a real lease.
  const write = gatedPurposeWrite(gateOpen, (r0: PurposeWrite) => {
    const r = isPurposeRecordType(r0.type) && !lease() ? { ...r0, body: { ...r0.body, local: true } } : r0;
    const key = isPurposeRecordType(r.type) ? purposeRecordKey(r.type, r.conversationKey, r.keyParts) : momentumRecordKey(r.type as MomentumRecordType, r.conversationKey, r.keyParts);
    return emit(r.type as MomentumRecordType, r.type === 'momentum-state' ? MOMENTUM_AGENT_KEY : r.conversationKey, key, r.body);
  });
  // §12: the purpose components on Momentum's spend ledger; each reservation acknowledged by every possible successor.
  const spend = new PurposeSpendLedger({
    holder: a.selfMachineId,
    emit: (recordKey, body) => emit('momentum-spend', MOMENTUM_SPEND_KEY, recordKey, body as unknown as Record<string, unknown>),
    readUnion: a.union,
    capCents: (c) => cfg().split[c], totalCapCents: () => cfg().maxDailyCents,
    peersToAck: () => { const away = awayMachines(); return pairedMachines().filter((m) => m !== a.selfMachineId && !away.has(m)); },
    askPeerHeld: async (machineId, blk) => {
      const send = purposeReviewHub.send();
      if (!send) return false;
      try {
        const r = await send(machineId, { type: 'purposeSpendHeld', day: blk.day, blockIds: blk.blockIds, holder: a.selfMachineId } as unknown as MeshCommand, { timeoutMs: 20_000 });
        return r.ok && (r.result as { held?: unknown } | undefined)?.held === true;
      } catch { return false; } // @silent-fallback-ok: an unanswered acknowledgement is not-held, so the call is not submitted (§12)
    },
  });
  const ask = (component: PurposeComponent, prompt: string, estimateCents: number): Promise<ModelResult> => meteredAsk(spend, a.model, component, prompt, estimateCents);
  // The registry: the Chief of Staff's bound projects with their owner-set priorities (S8's register).
  const registry = (): RegistryProject[] => {
    const cos = a.cosLoop() as { projectsSummary?: () => Array<{ conversationKey: string; title: string; parked?: boolean; closed?: boolean }>; priorityRegister?: () => { priorities: Map<string, { priority: string }> } } | null;
    if (!cos?.projectsSummary) return [];
    const pri = (() => { try { return cos.priorityRegister?.().priorities ?? new Map(); } catch { return new Map(); } })(); // @silent-fallback-ok: unreadable priorities read as Normal, never High
    return cos.projectsSummary().map((p) => ({ conversationKey: p.conversationKey, title: p.title, lifecycle: p.closed ? 'closed' : p.parked ? 'paused' : 'active', priority: (pri.get(p.conversationKey)?.priority as RegistryProject['priority']) ?? 'normal' }));
  };
  const topicOf = (key: string): number | null => { const m = /^telegram:(\d+)$/.exec(key); return m ? Number(m[1]) : null; };
  // Access (§3): a Telegram topic in the agent's group is readable by every bearer holder; any other source is restricted.
  const accessOf = (key: string): PurposeAccess => (topicOf(key) !== null ? { kind: 'all-bearers', sources: [key] } : { kind: 'restricted', sources: [key] });
  // The purpose record cache (rebuilt from scratch after a restart: one records-call per project).
  const records = new Map<string, { inputHash: string; revision: number; facts: PurposeFacts }>();
  const creditStates = new Map<number, CreditState>();
  const tm = a.topicMemory;
  /**
   * §3 Source: the agent's own conversation search, keyword and meaning, pool-wide (`scope=pool`) whenever more than one
   * machine is paired, so every machine's history is searched and an away machine is named, never silently missing.
   */
  const searchAnswers = async (q: string): Promise<Array<PoolSearchAnswer | null>> => {
    // The config the server loaded has its secrets merged in (Config.loadConfig → mergeConfigWithSecrets), so authToken is
    // the resolved value the server's own auth middleware compares against. A placeholder that survived a failed merge
    // is never sent as a token: the search is then unanswered and the record's coverage incomplete.
    const port = (a.config as { port?: number })?.port; const raw = (a.config as { authToken?: unknown })?.authToken;
    const token = typeof raw === 'string' && raw.length > 0 && !isSecretPlaceholder(raw) ? raw : null;
    if (!port || !token || q.trim().length < 3) return [null];
    const scope = pairedMachines().length > 1 ? '&scope=pool' : '';
    const one = async (mode: 'keyword' | 'meaning'): Promise<PoolSearchAnswer | null> => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/mobile/conversations/search?q=${encodeURIComponent(q)}&mode=${mode}&limit=50${scope}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
        if (res.status === 503 && mode === 'meaning') return { results: [] }; // no meaning index: the keyword answer stands for coverage
        if (!res.ok) return null;
        return await res.json() as PoolSearchAnswer;
      } catch { return null; } // @silent-fallback-ok: an unanswered search makes the record's coverage incomplete (couldn't check), never empty-and-complete
    };
    return [await one('keyword'), await one('meaning')];
  };
  const purpose = async (key: string): Promise<PurposeFacts> => {
    const title = registry().find((p) => p.conversationKey === key)?.title ?? key;
    let lastHash = '';
    const facts = await buildPurposeRecord({
      candidates: async () => {
        if (!tm || !tm.isReady()) return null;
        const t = topicOf(key);
        const own = t === null ? [] : tm.getRecentMessages(t, 400).filter((m) => m.fromUser);
        const isOwner = a.server?.isOwnerTelegramUser ?? (() => false);
        const ownerRow = (m: { fromUser: boolean; telegramUserId?: number }) => m.fromUser && isOwner(typeof m.telegramUserId === 'number' ? m.telegramUserId : null);
        // Search rows carry only a snippet and `fromUser`: each hit is read back from the stored rows, which hold the full
        // text and the adapter-recorded sender, and re-checked against the owner's identity (§4 Sender).
        const rows = new Map<number, ReturnType<NonNullable<typeof tm>['getRecentMessages']>>();
        const storedRows = (topicId: number) => { if (!rows.has(topicId)) rows.set(topicId, tm!.getRecentMessages(topicId, 400)); return rows.get(topicId)!; };
        const q = `${title}. ${(records.get(key)?.facts.deliverables ?? []).map((x) => x.what).join('. ')}`.slice(0, 200);
        const pool = poolSearchCandidates(await searchAnswers(q), (topicId, nativeId, snippet) => {
          const list = storedRows(topicId);
          // By the hit's message id when it names one (never by text then); by text only when it names none, and only
          // when exactly one stored row matches.
          if (nativeId !== null) return list.find((x) => x.messageId === nativeId) ?? null;
          const bySnippet = snippet.replace(/…/g, '').trim();
          if (bySnippet.length < 12) return null;
          const hits = list.filter((x) => x.text.includes(bySnippet));
          return hits.length === 1 ? hits[0] : hits.length > 1 ? 'ambiguous' : null;
        }, ownerRow);
        const seen = new Set<string>();
        const messages: CandidateMessage[] = [];
        for (const m of [...own.filter(ownerRow), ...pool.rows]) {
          const id = `${m.topicId}:${m.messageId}`;
          if (seen.has(id)) continue; seen.add(id);
          // Memory privacy: a message held private to its sender in another conversation never widens this project's
          // access; it is taken with a restricted scope, so nothing derived from it reaches a bearer reader or a brief.
          const conv = `telegram:${m.topicId}`;
          const priv = (m as { privacyScope?: string }).privacyScope === 'private' && conv !== key;
          messages.push({ messageId: id, conversationKey: conv, text: m.text, at: Date.parse(m.timestamp), sender: 'owner', forwarded: (m as { forwarded?: boolean }).forwarded === true, access: priv ? { kind: 'restricted', sources: [conv] } : accessOf(conv) });
        }
        // §3 Coverage: complete only when the (pool-wide) search reached every machine and searched everything, and
        // every hit was read back here. Otherwise the record names what is missing, and its verdicts are couldn't-check.
        const now = Date.now();
        return { messages, coverage: {
          conversations: [...new Set(messages.map((x) => x.conversationKey))], machines: pairedMachines(), through: now, complete: pool.complete,
          ...(pool.truncated ? { truncated: true } : {}), ...(pool.notes.length ? { notes: pool.notes } : {}),
          ...(pool.complete ? {} : { missing: (pool.failedMachines.length ? pool.failedMachines : ['unknown']).map((machineId) => ({ machineId, from: 0, to: now })), gaps: pool.gaps }),
        } };
      },
      ask: async (prompt) => { const r = await ask('purpose-records', prompt, 5); return r.kind === 'answer' ? r.text : null; },
      previous: () => records.get(key) ?? null,
      write: (r) => { if (r.type === 'purpose-record') lastHash = String((r.body as { coverage?: { inputHash?: string } }).coverage?.inputHash ?? ''); return write(r); },
      scrub: a.scrub, leaseEpoch: () => epochNow(), now: () => Date.now(),
    }, { conversationKey: key, title });
    // Amendment ask 2: the project's own open commitments ride on its facts as on-purpose deliverables (`cmt:<id>`). The
    // cache keeps the facts WITHOUT them (the builder can hand back a cached record), and the current list is attached on
    // every read, so a commitment closed since the last slot drops out even when the list goes empty.
    if (facts.recordRef && lastHash) records.set(key, { inputHash: lastHash, revision: facts.revision, facts: withoutCommitments(facts) });
    return withOpenCommitments(facts, commitmentsOf(key));
  };
  // Three outcomes, never collapsed: the list (which may be empty), unknown because the tracker returned null or threw
  // (reported), or unknown because no tracker is wired on this machine. Unknown rides on the facts as
  // `commitmentsUnknown`, so the verdict never reads side work a commitment might cover as drift.
  const commitmentsOf = (key: string): CommitmentsRead => {
    if (!a.commitments) return { unknown: 'commitment tracker not wired on this machine' };
    const unreadable = (reason: string): CommitmentsRead => {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.commitments', primary: 'Read the project\'s open commitments as on-purpose deliverables', fallback: 'Mark the commitments unknown this slot (drifted is not given)', reason, impact: 'This slot cannot tell whether side work serves a commitment, so the project is not called drifted on it.' }, key);
      return { unknown: reason };
    };
    let list: ReturnType<NonNullable<PurposeRuntimeArgs['commitments']>>;
    try { list = a.commitments(key); } catch (e) {
      // @silent-fallback-ok: not silent; the throw is reported (unreadable) and read as unknown, never as an empty list.
      // Its message is scrubbed: it reaches the record's coverage and the prompt.
      return unreadable(`commitment tracker threw: ${a.scrub(String((e as Error)?.message ?? e)).slice(0, 80)}`);
    }
    if (list === null) return unreadable('commitment tracker unreadable');
    return list.map((c) => ({ id: c.id, what: a.scrub(c.what) }));
  };
  let repoResolved: string | null | undefined = a.repo ?? undefined;
  const repoName = async (): Promise<string | null> => {
    if (repoResolved !== undefined) return repoResolved;
    const { execFile } = await import('node:child_process');
    const url = await new Promise<string>((res) => { execFile('git', ['-C', a.projectDir, 'remote', 'get-url', 'origin'], { timeout: 5_000 }, (err, out) => res(err ? '' : String(out).trim())); });
    const m = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(url);
    repoResolved = m ? m[1] : null;
    return repoResolved;
  };
  const repoMerged = async (win: { start: number; end: number }) => {
    if (!a.gh) return null;
    const repo = await repoName();
    if (!repo) return null; // no forge repository known: merged-PR evidence is couldn't-check, never "nothing merged"
    try {
      const r = await a.gh(['pr', 'list', '--repo', repo, '--state', 'merged', '--search', `merged:>=${new Date(win.start).toISOString().slice(0, 10)}`, '--json', 'number,headRefOid,createdAt,mergedAt,title', '--limit', '100']);
      if (r.code !== 0) return null;
      return (JSON.parse(r.stdout) as Array<{ number: number; headRefOid: string; createdAt: string; mergedAt: string; title: string }>)
        .map((p) => ({ pr: p.number, headSha: p.headRefOid, createdAt: Date.parse(p.createdAt), mergedAt: Date.parse(p.mergedAt), title: p.title }))
        .filter((p) => p.mergedAt > win.start && p.mergedAt <= win.end);
    } catch { return null; } // @silent-fallback-ok: a failed forge read is "evidence reader failed": the project is couldn't-check, never "nothing merged"
  };
  const mergedCache = new Map<string, Promise<Awaited<ReturnType<typeof repoMerged>>>>();
  // Amendment ask 1: the forge's open pull requests, listed once per window (the same gh path as the merged read). Null
  // is a failed read: every project's open-PR evidence is then couldn't-check, never "no open pull requests". A list that
  // comes back at its limit may have been cut (Instar had 331 open on 29 Nov), so it is unknown, never complete.
  const repoOpen = async (): Promise<OpenPrList> => {
    if (!a.gh) return null;
    const repo = await repoName();
    if (!repo) return null;
    const r = await a.gh(['pr', 'list', '--repo', repo, '--state', 'open', '--json', 'number,headRefOid', '--limit', String(OPEN_PR_LIST_LIMIT)]);
    return r.code === 0 ? readOpenPrList(r.stdout, OPEN_PR_LIST_LIMIT) : null;
  };
  const openCache = new Map<string, Promise<OpenPrList>>();
  const openCommits = new OpenPrCommitCache();
  // Amendment ask 1: one read of this machine's message store per window, shared by every project in the slot.
  const storeDir = path.join(a.stateDir, 'messages', 'store');
  const storeFs = { list: (d: string) => fs.promises.readdir(d), read: (f: string) => fs.promises.readFile(f, 'utf8') };
  const storeCache = new Map<string, Promise<StoreSnapshot>>();
  const agentName = String((a.config as { projectName?: unknown })?.projectName ?? '');
  /** The session names and ids bound to a project: running here now, or named on its own topic posts in the window. */
  const sessionsOf = (key: string, w: { start: number; end: number }): Set<string> => {
    const out = new Set<string>();
    const t = topicOf(key);
    if (t === null) return out;
    for (const r of a.server?.sessionManager?.listRunningSessions() ?? []) if (Number(r.telegramTopicId) === t) { out.add(r.tmuxSession); if (typeof r.id === 'string') out.add(r.id); }
    if (tm && tm.isReady()) for (const m of tm.getRecentMessages(t, 500)) if (!m.fromUser && m.sessionName && Date.parse(m.timestamp) > w.start - 86_400_000) out.add(m.sessionName);
    return out;
  };
  const cosSessions = (): Set<string> => {
    const named = a.liveConfig.get<unknown>('projectMomentum.purposeReview.chiefOfStaffSessions', undefined);
    const out = new Set<string>(Array.isArray(named) ? named.filter((x): x is string => typeof x === 'string') : []);
    for (const r of a.server?.sessionManager?.listRunningSessions() ?? []) if (/chief-of-staff/i.test(r.tmuxSession)) out.add(r.tmuxSession);
    return out;
  };
  const sessionMessagesFor = (key: string, w: { start: number; end: number }): Promise<SourceRead<SessionMessage>> => projectSessionMessageRead({
    conversationKey: key, agentName, ownerMachine: ownerMachineOf(key), selfMachine: a.selfMachineId,
    sessions: () => sessionsOf(key, w), cosSessions,
    snapshot: () => {
      const ck = `${w.start}:${w.end}`;
      if (!storeCache.has(ck)) { storeCache.clear(); storeCache.set(ck, readStoreWindow(storeDir, w, storeFs)); }
      return storeCache.get(ck)!;
    },
  });
  /**
   * Amendment ask 3: can the project's bound session be reached? Unreachable only on positive evidence: its owning
   * machine is marked away, or the session is listed here but its process is gone. Anything else is reachable or not known.
   */
  const reachOf = (key: string): SessionReach => {
    const owner = ownerMachineOf(key);
    if (owner !== a.selfMachineId) return awayMachines().has(owner) ? { state: 'unreachable', reason: `its machine ${owner.slice(0, 60)} is marked away` } : { state: 'unknown', reason: 'owned by another machine' };
    const t = topicOf(key);
    const sm = a.server?.sessionManager;
    if (t === null || !sm) return { state: 'unknown', reason: t === null ? 'no session binding for this conversation kind' : 'no session manager' };
    const r = sm.listRunningSessions().find((x) => Number(x.telegramTopicId) === t);
    if (!r) return { state: 'unknown', reason: 'no session running' };
    return sm.isSessionAlive(r.tmuxSession) ? { state: 'reachable' } : { state: 'unreachable', reason: 'its session is listed but its process is gone' };
  };
  // §8 Sending a brief: ownership re-resolved at dispatch (a session that lost ownership never receives it).
  const ownerMachineOf = (key: string): string => { const t = topicOf(key); try { return a.ownerOf?.(t !== null ? String(t) : key) ?? a.selfMachineId; } catch { return a.selfMachineId; } }; // @silent-fallback-ok: no ownership record means this machine (single-machine or unregistered), the registry's own convention
  const localSessionFor = (key: string): string | null => {
    const t = topicOf(key);
    const r = t === null ? undefined : a.server?.sessionManager?.listRunningSessions().find((x) => Number(x.telegramTopicId) === t);
    return r ? r.tmuxSession : null;
  };
  const latestBrief = (briefId: string): Record<string, unknown> | null => {
    const rows = a.union().entries.filter((e) => e.data.recordType === 'purpose-brief' && (e.data.body as { briefId?: unknown })?.briefId === briefId).map((e) => e.data.body as Record<string, unknown>);
    return rows.sort((x, y) => Number(y.at) - Number(x.at))[0] ?? null;
  };
  const latestRecord = (key: string): Record<string, unknown> | null => {
    const rows = a.union().entries.filter((e) => e.data.recordType === 'purpose-record' && e.data.conversationKey === key).map((e) => e.data.body as Record<string, unknown>);
    return rows.sort((x, y) => Number(y.revision) - Number(x.revision))[0] ?? null;
  };
  const sender = new PurposeBriefSender({
    mode: () => effectiveMode(modeNow(), posture()),
    resolveDestination: (key) => {
      const machineId = ownerMachineOf(key);
      if (machineId === a.selfMachineId) { const s = localSessionFor(key); return s ? { machineId, session: s } : null; }
      return { machineId, session: `conversation:${key}` }; // the receiving machine resolves its own session for the conversation
    },
    send: async (machineId, command) => {
      const local = machineId === a.selfMachineId ? getIntake() : null;
      if (local) return { ok: true, result: local.handle(command, a.selfMachineId) };
      const s = purposeReviewHub.send();
      return s ? s(machineId, command, { timeoutMs: 20_000 }) : { ok: false, reason: 'no-mesh' };
    },
    writeBrief: (body) => write({ type: 'purpose-brief', conversationKey: String(body.conversationKey), keyParts: [String(body.briefId), String(body.state), String(body.at)], body }),
    receiptFor: (briefId) => { const e = a.union().entries.find((x) => x.data.recordType === 'purpose-delivery-receipt' && (x.data.body as { briefId?: unknown })?.briefId === briefId); const st = (e?.data.body as { state?: unknown } | undefined)?.state; return st === 'consumed' || st === 'responded' ? st : null; },
    now: () => Date.now(),
  });
  /** §8 Revalidation: the holder's model-free facts for a held brief, from its own current records. */
  const briefFacts = (briefId: string): BriefCurrentFacts | null => {
    const b = latestBrief(briefId);
    if (!b) return null;
    const key = String(b.conversationKey);
    const rec = latestRecord(key);
    const facts = records.get(key)?.facts;
    // Every quote the brief rests on still matches its stored message; any owner message newer than the record's
    // revision that has not been judged yet means the direction may have moved.
    const t = topicOf(key);
    const msgs = tm && t !== null && tm.isReady() ? tm.getRecentMessages(t, 400) : [];
    const quotesMatch = (facts?.direction ?? []).filter((q) => q.verified).every((q) => { const id = q.messageId.split(':').pop(); const m = msgs.find((x) => String(x.messageId) === id); return !m || quoteMatches(q.text, m.text); });
    const recAt = Number(rec?.at ?? 0);
    const unjudged = msgs.some((m) => m.fromUser && Date.parse(m.timestamp) > recAt);
    return {
      builtFrom: { epoch: Number(b.leaseEpoch), ownerMachine: String(b.builtFromOwner ?? b.destinationMachine ?? ''), audienceAccess: String(b.audienceAccess ?? ''), recordRevision: Number(b.recordRevision) },
      current: { epoch: epochNow(), ownerMachine: ownerMachineOf(String(b.audience).startsWith('telegram:') ? String(b.audience) : key), audienceAccess: accessOf(String(b.audience).startsWith('telegram:') ? String(b.audience) : key).kind, recordRevision: Number(rec?.revision ?? b.recordRevision), quotesMatch, unjudgedOwnerMessages: unjudged },
    };
  };
  // §7 When the pool size changes: the `purpose-pool` entries, the copy of local finals into the shared tree, and the gate
  // that holds every slot on every machine until both are held. Pure decisions live in PurposeSlotFinality.growthGate.
  let stuckPushReason: string | null = null;
  const gitRepo = (): FinalsRepo | null => { const id = identity(); const root = id ? gitRootOf(id.registryPath) : null; return root && id ? createGitFinalsRepo({ repoDir: root, leaseFileRelPath: path.relative(root, id.registryPath) }) : null; };
  const poolEntries = () => a.union().entries.filter((e) => e.data.recordType === 'momentum-state' && (e.data.body as { kind?: unknown })?.kind === 'purpose-pool')
    .map((e) => ({ ...(e.data.body as { size: 'one' | 'several'; effectiveFrom: number; machineId?: string }), origin: e.origin }));
  const writePool = (size: 'one' | 'several') => write({ type: 'momentum-state', conversationKey: MOMENTUM_AGENT_KEY, keyParts: ['purpose-pool', size, a.selfMachineId], body: { kind: 'purpose-pool', size, effectiveFrom: Date.now(), machineId: a.selfMachineId } });
  // Once the gate has resolved for a former single machine (its copy landed, or it went away and its days were marked),
  // it is never evaluated again in this process, so no pass pays for git after growth has settled.
  let growthResolvedFor: string | null = null;
  let lastCopyAttemptAt = 0;
  const COPY_RETRY_MS = 10 * 60_000;
  /** Other machines' check, off the event loop: fetch, then test each `local-` copy in the fetched tree (read only). */
  const copyLandedAsync = async (former: string, markers: ReadonlyArray<{ slotId: string }>): Promise<boolean> => {
    const id = identity(); const root = id ? gitRootOf(id.registryPath) : null;
    if (!root) return false;
    const { execFile } = await import('node:child_process');
    const git = (args: string[]) => new Promise<number>((res) => { execFile('git', ['-C', root, ...args], { timeout: 30_000 }, (err) => res(err ? 1 : 0)); });
    if ((await git(['fetch', '--quiet'])) !== 0) return false;
    for (const m of markers) if ((await git(['cat-file', '-e', `FETCH_HEAD:${localCopyPath(m.slotId, former)}`])) !== 0) return false;
    return true;
  };
  const growthBlocked = async (): Promise<string | null> => {
    const paired = pairedMachines().length;
    const entries = poolEntries();
    if (paired <= 1) { if (!entries.some((e) => e.size === 'one' && e.machineId === a.selfMachineId)) writePool('one'); return null; }
    const former = entries.filter((e) => e.size === 'one').sort((x, y) => y.effectiveFrom - x.effectiveFrom)[0]?.machineId ?? null;
    if (!former) return null; // never a pool of one: nothing was finalized locally
    if (growthResolvedFor === former) return null;
    let several = entries.find((e) => e.size === 'several' && e.machineId === former) ?? null;
    let copyLanded = false;
    const markers = a.union().entries.filter((e) => e.data.recordType === 'purpose-final-marker' && e.origin === former).map((e) => e.data.body as { slotId: string });
    if (former === a.selfMachineId) {
      if (!several) { writePool('several'); several = { size: 'several', effectiveFrom: Date.now(), machineId: a.selfMachineId, origin: a.selfMachineId }; }
      const repo = gitRepo();
      if (!repo) { stuckPushReason = 'no shared git medium'; }
      else if (stuckPushReason && Date.now() - lastCopyAttemptAt < COPY_RETRY_MS) { /* a stuck push is retried every 10 minutes, not every pass */ }
      else {
        // The one synchronous git step left: the former single machine's one-time copy commit (retried at most every
        // 10 minutes while stuck, never again once it lands).
        lastCopyAttemptAt = Date.now();
        const r = copyLocalFinalsToShared({ repo, local: new LocalFinalsStore(path.join(a.stateDir, 'purpose-finals')), machineId: a.selfMachineId, verify });
        copyLanded = r.outcome === 'pushed' || r.outcome === 'nothing-to-copy';
        stuckPushReason = copyLanded ? null : `push ${r.outcome}`;
      }
    } else {
      copyLanded = await copyLandedAsync(former, markers);
    }
    const formerAway = a.union().entries.some((e) => e.data.recordType === 'machine-away' && (e.data.body as { machineId?: unknown })?.machineId === former);
    const formerDaily = a.union().entries.filter((e) => e.data.recordType === 'purpose-slot' && e.origin === former && (e.data.body as { kind?: unknown; state?: unknown })?.kind === 'daily' && (e.data.body as { state?: unknown }).state === 'complete').map((e) => e.data.body as Record<string, unknown>);
    const unmarked = formerDaily.filter((b) => !markers.some((m) => m.slotId === b.slotId)).map((b) => String(b.slotId));
    const g = growthGate({ pairedMachineCount: paired, selfMachineId: a.selfMachineId, formerSingleMachineId: former, poolEntry: several, copyLanded, formerAway, stuckPushReason: former === a.selfMachineId ? stuckPushReason : null, unmarkedFormerSlots: unmarked });
    for (const slotId of g.unknownSlots) {
      const b = formerDaily.find((x) => x.slotId === slotId)!;
      if (a.union().entries.some((e) => e.data.recordType === 'purpose-slot' && (e.data.body as { slotId?: unknown; state?: unknown }).slotId === slotId && (e.data.body as { state?: unknown }).state === 'unknown')) continue;
      write({ type: 'purpose-slot', conversationKey: PURPOSE_AGENT_KEY, keyParts: [slotId, 'unknown'], body: { slotId, kind: 'daily', scheduledAt: b.scheduledAt, windowStart: b.windowStart, windowEnd: b.windowEnd, timezone: b.timezone, leaseEpoch: epochNow(), state: 'unknown', unknownReason: 'unreplicated-local-final', at: Date.now() } });
    }
    if (g.cosNote) momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.poolGrowth', primary: 'Share the pool-of-one daily finals with the new machine before any slot runs', fallback: g.coverageNote ?? 'Hold every slot', reason: g.reason ?? 'unknown-slots', impact: 'The daily purpose review waits, or some earlier days are marked unknown.' }, `growth:${g.reason ?? 'unknown'}`);
    growthNote = g.coverageNote;
    if (g.mayRunSlots && (copyLanded || g.unknownSlots.length > 0 || unmarked.length === 0)) growthResolvedFor = former;
    return g.mayRunSlots ? null : g.reason;
  };
  let growthNote: string | null = null;
  const nextSlotAfterNow = () => { const c = cfg(); const now = Date.now(); const zone = (a.config as { timezone?: string })?.timezone || 'America/Los_Angeles'; return Math.min(nextOccurrence(now, c.dailyAt, zone), ...c.windowsAt.map((w) => nextOccurrence(now, w, zone))); };
  // §8 Sending a brief, shared by the pass and the re-ask step: ownership re-resolved, facts recorded for revalidation.
  const dispatchBrief = async (b: { briefId: string; conversationKey: string; slotId: string; audience: string; stage: string; text: string; recordRevision: number }): Promise<{ state: string; reason?: string }> => {
    const audienceKey = b.audience.startsWith('telegram:') || b.audience.startsWith('app:') ? b.audience : b.conversationKey;
    const prior = latestBrief(b.briefId);
    const r = await sender.send({
      briefId: b.briefId, slotId: b.slotId, conversationKey: audienceKey, audience: b.audience, stage: b.stage, epoch: epochNow(), recordRevision: b.recordRevision,
      envelope: b.text, builtFrom: { epoch: epochNow(), ownerMachine: ownerMachineOf(audienceKey), audienceAccess: accessOf(audienceKey).kind, recordRevision: b.recordRevision },
      priorState: (prior?.state as BriefState | undefined) ?? null, nextSlotAt: nextSlotAfterNow(),
    });
    return { state: r.state, ...(r.reason ? { reason: r.reason } : {}) };
  };
  const extensions = buildExtensions();
  const service = new PurposeReviewService({
    config: () => ({ ...cfg(), mode: modeNow() }), momentumEnabled: a.momentumEnabled, gateOpen, holdsLease: a.holdsLease,
    leaseEpoch: () => epochNow(),
    // Only an epoch this machine holds through its own committed acquisition (the coordinator's own CAS, §7).
    epochIsLocal: () => !lease(),
    committedOwnEpoch: () => { const l = lease(); if (!l) return pairedMachines().length <= 1; const cur = l.currentLease(); return l.holdsLease() && cur?.holder === a.selfMachineId; },
    selfMachineId: a.selfMachineId, readUnion: a.union, write, pool: posture,
    configuredZone: () => (a.config as { timezone?: string })?.timezone ?? null,
    registry,
    hasNewEvidence: (key, since) => {
      const t = topicOf(key);
      if (!tm || !tm.isReady()) return null;
      if (t === null) return false;
      return tm.getRecentMessages(t, 50).some((m) => !m.fromUser && Date.parse(m.timestamp) > since);
    },
    evidence: async (key, win) => {
      const ck = `${win.start}:${win.end}`;
      if (!mergedCache.has(ck)) { mergedCache.clear(); mergedCache.set(ck, repoMerged(win)); }
      const merged = await mergedCache.get(ck)!;
      const stamps = purposeReviewHub.replyLink() as unknown as { stamps?: (f: { conversationKey?: string; sinceMs?: number }) => Array<{ outgoingMessageId: string; purposeReplyOf: string; requestId: string | null; path: string }> } | null;
      const stampList = stamps?.stamps ? stamps.stamps({ conversationKey: key, sinceMs: win.start }) : [];
      const read = a.union();
      // Amendment ask 1: open pull requests tied to the project, with commits and patch ids from this checkout.
      if (!openCache.has(ck)) { openCache.clear(); openCache.set(ck, repoOpen()); }
      const open = await openPrEvidence({
        conversationKey: key, list: await openCache.get(ck)!, links: linksFromUnion(read.entries), readings: readingsFromUnion(read.entries), cache: openCommits,
        read: (pr) => readOpenPrCommits(purposeWorktreeGit, a.projectDir, pr),
      });
      const sessionMsgs = await sessionMessagesFor(key, win);
      const evd = gatherEvidence(read.entries, {
        mergedPrs: () => merged,
        openPrs: () => open,
        sessionMessages: () => sessionMsgs,
        sessionReach: reachOf,
        outgoing: (k, w) => {
          const t = topicOf(k);
          if (!tm || !tm.isReady()) return null;
          // An app conversation's history is not read here: unknown, never "sent nothing" (Amendment ask 1).
          if (t === null) return { unknown: 'an app conversation\'s posts are not read by this review' };
          const msgs = tm.getRecentMessages(t, 500);
          return msgs.filter((m) => !m.fromUser && Date.parse(m.timestamp) > w.start && Date.parse(m.timestamp) <= w.end).map((m) => {
            const st = stampList.find((s) => s.outgoingMessageId === String(m.messageId));
            const requester = requesterOfRequestId(st?.requestId ?? null);
            const linked = st ? msgs.find((x) => `${x.topicId}:${x.messageId}` === st.purposeReplyOf || String(x.messageId) === st.purposeReplyOf) : undefined;
            return { id: String(m.messageId), at: Date.parse(m.timestamp), text: m.text, path: st?.path ?? 'telegram-reply', replyLink: st && st.requestId && requester ? { requestId: st.requestId, requester } : null, linkedText: linked?.text ?? null };
          });
        },
        checks: (k, w) => read.entries.filter((e) => e.data.recordType === 'check-result' && e.data.conversationKey === k).map((e) => e.data.body as { nodeId?: unknown; outcome?: unknown; at?: unknown })
          .filter((b) => b.outcome === 'pass' && Number(b.at) > w.start && Number(b.at) <= w.end).map((b) => ({ ref: `check:${String(b.nodeId)}`, at: Number(b.at) })),
        lifecycle: (k) => { const p = registry().find((x) => x.conversationKey === k); return p ? (p.lifecycle === 'merged' ? 'merged' : p.lifecycle) : 'active'; },
        machines: pairedMachines, creditStates,
      }, key, win, Date.now());
      // §5 Measuring coverage honestly. Scope, stated plainly: a reply link is stamped by the server that sent the reply,
      // in that machine's own sidecar, which does not replicate. This review reads this machine's sidecar only, so with
      // more than one paired machine a reply sent elsewhere reads "no requester recorded" here, and the requester
      // coverage says so by name rather than counting those replies as covered.
      const others = pairedMachines().filter((x) => x !== a.selfMachineId);
      return { ...evd, coverage: { ...evd.coverage, replyLinks: { scope: 'replies sent through this machine', complete: others.length === 0, ...(others.length ? { notCovered: others } : {}) } } };
    },
    purpose, ask, stallStanding: a.stallStanding,
    beginPass: () => spend.beginPass(),
    growthBlocked,
    finalizeAndPublish: async (slot, manifestHash, completedAt, mode) => finalizeAndPublish(slot.slotId, slot.folderDate ?? null, manifestHash, completedAt, mode),
    // §8: dispatch mode only (the pass records not-sent-observe itself in observe mode). Ownership is re-resolved here.
    sendBrief: dispatchBrief,
    extensions: () => extensions,
    manifestOmissions: () => { const o = standingOmission(resolveStandingProject(cfg().standingProjectKey, registry())); return o ? [o] : []; },
    // The ladder's evidence rows (src/data/feature-ladders.json, projectMomentum.purposeReview).
    evidenceRow: (reason, context) => { featureEvidence.record('projectMomentum.purposeReview', { kind: 'fired', reason, ...(context ? { context } : {}) }); },
    cosNote: (reason, text) => momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.note', primary: 'The daily purpose review runs and publishes as configured', fallback: text, reason, impact: 'The Chief of Staff should look at the purpose review coverage.' }, reason),
    log: a.log,
  });

  /** §7: write the final (git medium, or the local store on a pool of one), then render the folder from the records. */
  async function finalizeAndPublish(slotId: string, folderDate: string | null, manifestHash: string, completedAt: number, mode: 'observe' | 'dispatch'): Promise<{ outcome: string }> {
    const p = posture();
    const l = lease();
    const epoch = epochNow();
    if (!folderDate || epoch <= 0) return { outcome: 'no-folder-date' };
    let accepted: { completedAt: number } | null = null;
    const id = identity();
    const root = id ? gitRootOf(id.registryPath) : null;
    if (p.size === 'one' && (!root || !l || l.hasNoSharedMedium())) {
      const store = new LocalFinalsStore(path.join(a.stateDir, 'purpose-finals'));
      const c = signCandidate({ slotId, manifestHash, completedAt, epoch, machineId: a.selfMachineId }, sign);
      const existing = store.accepted(slotId, a.selfMachineId, verify);
      if (!existing) store.write(c);
      const acc = store.accepted(slotId, a.selfMachineId, verify);
      if (!acc) return { outcome: 'final-not-accepted' };
      write({ type: 'purpose-final-marker', conversationKey: PURPOSE_AGENT_KEY, keyParts: [slotId], body: finalMarkerBody({ machineId: a.selfMachineId, slotId, candidatePath: acc.path, candidateContent: acc.content, epoch: acc.candidate.epoch, at: Date.now() }) });
      accepted = { completedAt: acc.candidate.completedAt };
    } else {
      if (!root || !id) return { outcome: 'no-shared-medium' };
      const repo: FinalsRepo = createGitFinalsRepo({ repoDir: root, leaseFileRelPath: path.relative(root, id.registryPath) });
      const w = writeFinal(repo, { slotId, manifestHash, completedAt, epoch, machineId: a.selfMachineId, posture: p }, sign, verify);
      if (w.outcome !== 'written' && w.outcome !== 'already-final') return { outcome: w.outcome };
      const acc = acceptedCandidateDeepening(repo, slotId, verify);
      if (acc.status !== 'accepted') return { outcome: `final-${acc.status}` };
      accepted = { completedAt: acc.candidate.completedAt };
    }
    const rendered = renderFolder({ slotId, projects: renderProjects(slotId) });
    const dir = mode === 'dispatch' ? purposeDispatchDirFor(a.stateDir) : purposeObserveDirFor(a.stateDir);
    const pub = publishFolder(dir, folderDate, rendered, accepted.completedAt);
    return { outcome: pub.outcome };
  }

  /** Every machine renders the same folder from the replicated verdicts and records (§7). */
  function renderProjects(slotId: string): RenderProject[] {
    const read = a.union();
    const byKey = new Map<string, Record<string, unknown>>();
    for (const e of read.entries) {
      if (e.data.recordType !== 'purpose-verdict') continue;
      const b = e.data.body as Record<string, unknown>;
      if (b.slotId !== slotId) continue;
      const prev = byKey.get(String(b.conversationKey));
      if (!prev || effectiveEpoch(prev) < effectiveEpoch(b)) byKey.set(String(b.conversationKey), b);
    }
    const reg = registry();
    const out: RenderProject[] = [];
    for (const [key, v] of byKey) {
      if (v.verdict === 'couldnt-check') continue;
      const p = reg.find((x) => x.conversationKey === key);
      const slug = (p?.title ?? key).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'project';
      const facts = records.get(key)?.facts;
      const t = topicOf(key);
      const today = new Date().toISOString().slice(0, 10);
      const deliverables = proposedDeliverables(read.entries, key).map((pd) => {
        const c = confirmedDeliverable(read.entries, key, pd.deliverableId);
        const st = deliverableState(read.entries, key, pd.deliverableId);
        return { id: pd.deliverableId, what: pd.what, proposedDate: pd.proposedDate, confirmed: c.confirmed, targetDate: c.confirmed ? c.target : null, open: st !== 'done' && st !== 'closed' };
      });
      const items = Array.isArray(v.items) ? v.items as Array<{ kind?: string; class?: string }> : [];
      out.push({
        conversationKey: key, slug, title: p?.title, verdict: v.verdict as RenderProject['verdict'], verdictWhy: String(v.verdictWhy ?? ''),
        rating: { verdict: v.verdict as RenderProject['verdict'], registry: p?.lifecycle === 'paused' ? 'paused' : p?.lifecycle === 'closed' ? 'closed' : p?.lifecycle === 'finished' ? 'finished' : 'active', mergedInto: null, stallStanding: a.stallStanding(key), blockerOnIntended: realWaitCovers(read.entries, key, Date.now()), onPurposeInProgress: items.some((i) => i.kind === 'in-progress' && i.class !== 'side-quest'), confirmedDeliverableNotPastDate: deliverables.some((x) => x.open && x.confirmed && !!x.targetDate && x.targetDate >= today) },
        quotes: (facts?.direction ?? []).map((q, i) => ({ kind: i === 0 ? 'origin' as const : 'change' as const, messageId: q.messageId, date: '', text: q.text, verified: q.verified, sourceTopicId: t, sourceConversationKey: key })),
        deliverables, access: (v.access as PurposeAccess) ?? { kind: 'restricted', sources: [] }, recordRef: String(v.recordRef ?? ''), verdictRef: `${String(v.slotId)}|${key}`, leaseEpoch: Number(v.leaseEpoch),
      });
    }
    return out;
  }

  // §8: the receiving intake (every machine), with S11's own two SQLite files. Opened lazily, on first use with the
  // gate open, so an agent with the review off opens no store and reconciles nothing at boot.
  let intakeInst: PurposeBriefIntake | null = null;
  let intakeFailedAt = 0;
  const sm = a.server?.sessionManager;
  // §8: the receiving machine pulls the lease through the coordinator's own pull path before it checks who holds it
  // (bounded: a pull that does not answer in 10 seconds leaves the last observed view, which the check then reads).
  const pullLeaseFresh = async (): Promise<void> => {
    const l = lease();
    if (!l?.pullFromPeers) return;
    await Promise.race([l.pullFromPeers().catch(() => undefined /* @silent-fallback-ok: an unanswered pull leaves the observed lease, which the holder check reads */), new Promise((r) => setTimeout(r, 10_000).unref?.())]);
  };
  const askCurrentInner = createAskCurrent({
    pullLease: holderNow,
    send: async (m, cmd) => { const s = purposeReviewHub.send(); return s ? s(m, cmd) : { ok: false }; },
    verify, nonce: () => crypto.randomUUID(),
  });
  const getIntake = (): PurposeBriefIntake | null => {
  if (!gateOpen()) return null;
  if (intakeInst) return intakeInst;
  if (intakeFailedAt && Date.now() - intakeFailedAt < 10 * MIN) return null;
  try {
    const rows = new PurposeDeliveryRows(a.stateDir);
    const custody = new PurposeCustody(a.stateDir);
    const intake = new PurposeBriefIntake({
      selfMachineId: a.selfMachineId, rows, custody,
      pullLease: holderNow,
      seenReplicated: (briefId, now) => a.union().entries.some((e) => e.data.recordType === 'purpose-intake-seen' && (e.data.body as { briefId?: unknown; expiresAt?: unknown })?.briefId === briefId && Number((e.data.body as { expiresAt?: unknown }).expiresAt) > now),
      writeRecord: (type, body) => write({ type, conversationKey: PURPOSE_AGENT_KEY, keyParts: [String(body.briefId), String(body.state ?? 'seen')], body }),
      sessionFramework: (s) => { const r = sm?.listRunningSessions().find((x) => x.tmuxSession === s); return r ? String(r.framework ?? CLAUDE_CODE_FRAMEWORK) : null; },
      // S11's own matcher reads the destination's own record of what it received (§6): the Claude Code transcript, or
      // the Codex rollout for a Codex session. No path here means the intake refuses the brief with its reason.
      transcriptPath: (s) => {
        const r = sm?.listRunningSessions().find((x) => x.tmuxSession === s);
        if (!r) return null;
        const fw = String(r.framework ?? CLAUDE_CODE_FRAMEWORK);
        const sid = typeof r.claudeSessionId === 'string' ? r.claudeSessionId : typeof r.frameworkSessionId === 'string' ? r.frameworkSessionId : null;
        if (!sid || !matcherSupports(fw)) return null;
        const p = resolveFrameworkTranscriptPath({ framework: fw, sessionId: sid, projectDir: typeof r.cwd === 'string' ? r.cwd : a.projectDir });
        return p || null;
      },
      sessionExists: (s) => !!sm?.isSessionAlive(s),
      boundTo: (s, key) => { const t = topicOf(key); const r = sm?.listRunningSessions().find((x) => x.tmuxSession === s); return !!r && t !== null && Number(r.telegramTopicId) === t; },
      // §6: both run on THIS machine at custody. UsageLimitWatch reports only its own machine; an unreadable state holds.
      usageLimited: () => { try { return activeUsageLimitWatch()?.isLimited() === true; } catch { return true; } }, // @silent-fallback-ok: an unreadable limit state holds the brief (never types into a possibly stuck terminal)
      paneShowsMenu: (s) => { const tail = sm?.captureOutput(s, 30) ?? null; return tail === null ? true : tailShowsMenu(tail); },
      askCurrent: async (entry) => { await pullLeaseFresh(); return askCurrentInner(entry); },
      inject: async (s, text) => {
        if (!sm?.injectMessage(s, text, { firstParty: { source: 'purpose-review' } })) throw new Error('inject-failed');
        // §5 Request ids: a Momentum brief is a Momentum request in the session's current turn.
        const id = crypto.createHash('sha256').update(text).digest('hex').slice(0, 24);
        purposeReviewHub.replyLink()?.delivered({ sessionName: s, messageId: `brief:${id}`, conversationKey: null, fromOwner: false, requestId: `momentum-brief-${id}` });
      },
      sessionFor: localSessionFor,
      nextSlotAt: () => { const c = cfg(); const now = Date.now(); const zone = (a.config as { timezone?: string })?.timezone || 'America/Los_Angeles'; return Math.min(nextOccurrence(now, c.dailyAt, zone), ...c.windowsAt.map((w) => nextOccurrence(now, w, zone))); },
      retryWindowEnd: () => { const c = cfg(); const zone = (a.config as { timezone?: string })?.timezone || 'America/Los_Angeles'; const n1 = nextOccurrence(Date.now(), c.dailyAt, zone); return nextOccurrence(n1, c.dailyAt, zone); },
      strandedDraftMarker: () => false,
      now: () => Date.now(),
    });
    intake.boot();
    intakeInst = intake;
  } catch (e) {
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.intake', primary: 'Open S11\'s own delivery and custody stores', fallback: 'Refuse every brief on this machine (the sender records couldn\'t send)', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: 'Briefs cannot reach sessions on this machine until the stores open.' });
    intakeFailedAt = Date.now();
  }
  return intakeInst;
  };
  purposeReviewHub.register({
    gateOpen,
    dispatchDir: purposeDispatchDirFor(a.stateDir),
    handlers: {
      purposeBrief: ((h) => async (cmd: MeshCommand, sender: string, env: unknown) => { await pullLeaseFresh(); return h(cmd, sender, env as never); })(purposeBriefHandler(() => getIntake())),
      purposeBriefCurrent: purposeBriefCurrentHandler(() => (gateOpen() ? { selfMachineId: a.selfMachineId, holdsLease: a.holdsLease, currentEpoch: () => epochNow(), facts: briefFacts, sign } : null)),
      purposeSpendHeld: ((h) => (cmd: unknown) => (gateOpen() ? h(cmd) : { held: false, missing: [] }))(purposeSpendHeldHandler(a.union)),
    },
    // §7, F20: keyed on the configured dir being S11's dispatch folder, never on the flag.
    accessFilter: (review, dir) => purposeReviewAccessFilter(review, {
      configuredDir: dir, dispatchDir: purposeDispatchDirFor(a.stateDir),
      readFile: (abs) => { try { return fs.readFileSync(abs, 'utf8'); } catch { return null; } }, // @silent-fallback-ok: a missing result file withholds that rating (fail closed)
      recordByHash: (ref) => { const e = a.union().entries.find((x) => x.data.recordType === 'purpose-record' && (x.data.body as { hash?: unknown })?.hash === ref); return e ? { access: (e.data.body as { access?: unknown }).access } : null; },
      // A verdict reference names its slot AND its project (`<slotId>|<conversationKey>`): one slot holds many verdicts.
      verdictByRef: (ref) => {
        const i = ref.indexOf('|'); if (i <= 0) return null;
        const slotId = ref.slice(0, i); const key = ref.slice(i + 1);
        const rows = a.union().entries.filter((x) => x.data.recordType === 'purpose-verdict' && x.data.conversationKey === key && (x.data.body as { slotId?: unknown })?.slotId === slotId);
        const e = rows.sort((p, q) => effectiveEpoch(q.data.body as Record<string, unknown>) - effectiveEpoch(p.data.body as Record<string, unknown>))[0];
        return e ? { access: (e.data.body as { access?: unknown }).access } : null;
      },
      sourceOpenToAllBearers: (k) => accessOf(k).kind === 'all-bearers',
    }),
  });
  const reply = startPurposeReplyLink({ stateDir: a.stateDir, gateOpen, sessionEvents: (sm as never) ?? null, isOwnerTelegramUser: a.server?.isOwnerTelegramUser ?? (() => false), subscribeStop: a.subscribeStop, log: a.log });
  // §6: this machine's own worktree readings at every slot boundary (every machine, not only the holder).
  let lastReadingSlot = '';
  const readWorktrees = async (prOpener: boolean, only?: string) => {
    if (!gateOpen() || !sm) return { outcome: 'off' };
    const c = cfg(); const zone = (a.config as { timezone?: string })?.timezone || 'America/Los_Angeles';
    const now = Date.now();
    const slotAt = Math.max(lastOccurrence(now, c.dailyAt, zone), ...c.windowsAt.map((w) => lastOccurrence(now, w, zone)));
    if (!prOpener && String(slotAt) === lastReadingSlot) return { outcome: 'current' };
    // A worktree's binding is the session binding recorded on this machine for the session working in it (§6).
    const wts: WorktreeInput[] = sm.listRunningSessions().filter((s) => typeof s.cwd === 'string' && (!only || s.tmuxSession === only)).map((s) => ({ path: String(s.cwd), conversationKey: typeof s.telegramTopicId === 'number' ? `telegram:${s.telegramTopicId}` : null }));
    const git = purposeWorktreeGit;
    const indexMtime = (p: string): number | null => { try { return fs.statSync(path.join(p, '.git')).mtimeMs; } catch { return null; } }; // @silent-fallback-ok: an unreadable index time is recorded as unknown on the entry, never as fresh
    const bodies = await readMachineWorktrees(wts, { machineId: a.selfMachineId, git, indexMtime, now: () => Date.now() }, { prOpener });
    let outcome = bodies.length ? 'emitted' : 'nothing-to-read';
    for (const b of bodies) {
      const r = write({ type: 'purpose-worktree-reading', conversationKey: PURPOSE_AGENT_KEY, keyParts: [a.selfMachineId, String((b as { readAt?: unknown }).readAt), String((b as { page?: unknown }).page)], body: b });
      if (r.outcome !== 'emitted' && r.outcome !== 'accepted') outcome = r.outcome;
    }
    if (!prOpener) lastReadingSlot = String(slotAt);
    return { outcome };
  };
  // The review's slots run inside the lease holder's Momentum pass (projectMomentumRuntime pushes service.tick() into
  // it). This per-machine timer runs only what §6 and §8 place on EVERY machine, not on the holder: this machine's own
  // worktree readings at each slot boundary, and the custody pass of briefs this machine received.
  const tick = setInterval(() => {
    void readWorktrees(false).catch(() => { /* @silent-fallback-ok: a failed reading leaves that machine's coverage incomplete (couldn't check), never stale */ });
    const intake = getIntake();
    if (intake) void intake.custodyPass().catch(() => { /* @silent-fallback-ok: custody entries stay held and are retried next pass */ });
  }, 3 * MIN);
  tick.unref?.();
  const coverage = () => {
    const c = cfg();
    const p = posture();
    return {
      enabled: gateOpen(), configuredMode: c.mode, cutoverMode: modeNow(), effectiveMode: effectiveMode(modeNow(), p), pool: p, poolGrowth: growthNote, stuckPushReason,
      lastOutcome: service.status().lastOutcome, uninstrumentedReplyPaths: ['threadline'], ownerAsks: ownerAskVolume(a.union().entries, Date.now()),
      components: Object.fromEntries(PURPOSE_COMPONENTS.map((k) => [k, { capCents: c.split[k], spentCents: spend.spentToday(k) }])),
      // Amendment ask 4: the graduation evidence the cutover is gated on (daily reviews, window checks, prototype agreement).
      graduation: graduationEvidence(a.union().entries),
    };
  };
  /** Amendment ask 4: the prototype's verdict folder, read only (a listing and file reads), or null when not configured. */
  // Resolved on every use against the project directory; the default path counts whenever it holds check folders.
  const prototypeComparison = () => resolvePrototypeComparison({
    configuredDir: a.liveConfig.get<unknown>('projectMomentum.purposeReview.prototypeVerdictsDir', undefined), projectDir: a.projectDir,
    waiver: a.liveConfig.get<unknown>('projectMomentum.purposeReview.prototypeComparison', undefined),
  });
  const prototypeReader = (): PrototypeReader | null => {
    const dir = prototypeComparison().dir;
    if (!dir) return null;
    const listOf = (d: string): string[] | null => { try { return fs.readdirSync(d); } catch (e) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.prototypeComparison', primary: 'Read the prototype review\'s verdict folder', fallback: 'Record no comparison this tick; the next tick retries', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: 'The comparison the cutover waits for is late.' }, 'list');
      return null;
    } };
    return {
      list: () => listOf(dir),
      files: (folder) => listOf(path.join(dir, folder)),
      // Missing is absent (the grace period covers late writes); any other read failure is reported and leaves the folder
      // unknown for this tick, never "no prototype verdict".
      read: (folder, file) => {
        try { return fs.readFileSync(path.join(dir, folder, file), 'utf8'); } catch (e) {
          if ((e as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
          momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.prototypeComparison', primary: 'Read a prototype verdict file', fallback: 'Leave the folder uncompared this tick; the next tick retries', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: 'The comparison the cutover waits for is late.' }, `read:${folder}`);
          return { failed: String((e as Error)?.message ?? e).slice(0, 80) };
        }
      },
    };
  };
  /** The pass extensions (§8 tree check, re-asks, held decisions; §9 self-review, standing project; §10 documents, outcomes; §5 attribution). */
  function buildExtensions(): PurposeExtension[] {
    const board = () => a.workBoard?.() ?? null;
    const titleOf = (key: string) => registry().find((p) => p.conversationKey === key)?.title ?? key;
    const note = (reason: string, text: string) => momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.note', primary: 'The daily purpose review runs as configured', fallback: text, reason, impact: 'The Chief of Staff should read this purpose review note.' }, reason);
    // The owner's own conversation for documents and feed notices: configured, else the standing project's conversation.
    const ownerConversation = () => a.liveConfig.get<string | undefined>('projectMomentum.purposeReview.ownerConversationKey', undefined) ?? cfg().standingProjectKey;
    const outgoingOf = (key: string, w: { start: number; end: number }) => {
      const t = topicOf(key);
      if (!tm || !tm.isReady() || t === null) return null;
      return tm.getRecentMessages(t, 500).filter((m) => !m.fromUser && Date.parse(m.timestamp) > w.start && Date.parse(m.timestamp) <= w.end).map((m) => ({ id: String(m.messageId), at: Date.parse(m.timestamp), text: m.text }));
    };
    const stampsOf = (key: string) => { const st = purposeReviewHub.replyLink() as unknown as { stamps?: (f: { conversationKey?: string }) => Array<{ outgoingMessageId: string; purposeReplyOf: string; path: string }> } | null; return st?.stamps ? st.stamps({ conversationKey: key }) : []; };
    const details: AssignmentDetails = (key, ref) => {
      const id = ref.startsWith('msg:') ? ref.slice(4) : ref;
      const st = stampsOf(key).find((x) => x.outgoingMessageId === id);
      const t = topicOf(key);
      const msgs = tm && t !== null && tm.isReady() ? tm.getRecentMessages(t, 500) : [];
      const cited = msgs.find((m) => String(m.messageId) === id);
      const linked = st ? msgs.find((m) => String(m.messageId) === st.purposeReplyOf || `${m.topicId}:${m.messageId}` === st.purposeReplyOf) : undefined;
      return st && cited ? { path: st.path, linkedText: linked?.text ?? '', citedWork: cited.text } : null;
    };
    return [
      selfReviewExtension({
        standingKey: () => cfg().standingProjectKey, boundSession: (k) => localSessionFor(k), outgoing: outgoingOf, purpose,
        recordRevisions: (w) => a.union().entries.filter((e) => e.data.recordType === 'purpose-record').map((e) => e.data.body as { conversationKey: string; revision: number; at: number }).filter((b) => b.at > w.start && b.at <= w.end),
        cosNote: note,
      }),
      createTreeCheck({ cards: () => { const b = board(); return b ? treeCheckCardOps(() => b) : null; }, ownerApproved: ownerApprovedPlanItems, projectName: titleOf }),
      createDeliverableReasks({
        reask: async (key, deliverableId, slotId) => {
          const d = proposedDeliverables(a.union().entries, key).find((x) => x.deliverableId === deliverableId);
          const facts = records.get(key)?.facts;
          const built = buildBrief({ purpose: facts?.direction ?? [], verdict: 'deliverable not confirmed', items: [], nextDeliverable: d ? { what: d.what, date: d.proposedDate } : null, sideQuestHomes: [], reviewerNote: `Please confirm this deliverable with a milestone node carrying purposeDeliverableId ${deliverableId}.`, audienceMayRead: (acc) => !!acc && (acc as { kind?: string }).kind === 'all-bearers' });
          return dispatchBrief({ briefId: briefIdFor(key, slotId, 're-ask', key), conversationKey: key, slotId, audience: key, stage: 're-ask', text: built.text, recordRevision: facts?.revision ?? 0 });
        },
        handToStall: (key) => { a.handToStall?.(key); },
      }),
      // §8: the verdict call may hand an overdue or urgent deliverable to the stall path at once (dispatch only).
      { name: 'urgent-hand-over', afterProject: (ctx, r) => {
        if (!r.urgentHandOver || r.slot.kind !== 'daily') return;
        if (ctx.mode !== 'dispatch') { ctx.write({ type: 'purpose-outcome', conversationKey: r.key, keyParts: ['urgent', r.slot.slotId], body: { subjectType: 'verdict', subjectRef: `urgent/${r.slot.slotId}`, leaseEpoch: ctx.epoch, outcome: 'would-hand-to-stall', at: ctx.now } }); return; }
        a.handToStall?.(r.key);
      } },
      heldDecisionExtension({
        cards: () => { const b = board(); return b ? priorityCardOps(() => b) : null; }, proposalFor: (r) => r.lifecycleProposal, nameOf: titleOf,
        // No recorded role covers a reversible lifecycle action for the review yet: each is reported as a proposal (§8).
        roleCovers: () => false,
        applyLifecycle: async (key, action, target) => {
          const cos = a.cosLoop() as { applyLifecycle?: (k: string, action: string, target: string | null) => Promise<{ ok: boolean }> | { ok: boolean } } | null;
          return cos?.applyLifecycle ? cos.applyLifecycle(key, action, target) : { ok: false };
        },
        cosRequest: (key, text) => note(`purpose-close-${key}`, text),
      }),
      closePolicyCardExtension({ cards: () => { const b = board(); return b ? priorityCardOps(() => b) : null; } }),
      standingProjectExtension({ standingKey: () => cfg().standingProjectKey, timezone: () => (a.config as { timezone?: string })?.timezone ?? null, schedule: () => ({ dailyAt: cfg().dailyAt, windowsAt: cfg().windowsAt }), cosNote: note }),
      ownerDocumentExtension({
        ownersFor: () => ['owner'],
        // The owner reads every conversation of his own agent; anyone else only an all-bearers source.
        mayRead: (owner, access) => owner === 'owner' || (!!access && (access as { kind?: string }).kind === 'all-bearers'),
        publishDoc: (input) => { const primary = input.owner === 'project-alignment' ? cfg().standingProjectKey : ownerConversation(); return primary ? purposeReviewHub.publishDoc({ title: input.title, markdown: input.markdown, primary }) : { ok: false }; },
        shadowRecipient: () => (cfg().standingProjectKey ? 'project-alignment' : null),
        notify: (_cat, text) => { const t = topicOf(ownerConversation() ?? ''); if (t !== null) a.server?.notify?.(t, text); },
        titleOf,
      }),
      outcomesExtension({
        ownerCorrections: (key, since) => a.union().entries.filter((e) => e.data.recordType === 'purpose-outcome' && e.data.conversationKey === key && /^owner-(agreed|corrected)$/.test(String((e.data.body as { outcome?: unknown })?.outcome)))
          .map((e) => e.data.body as { subjectRef: string; outcome: string; at: number }).filter((b) => b.at >= since)
          .map((b) => ({ verdictSlotId: b.subjectRef, at: b.at, agreed: b.outcome === 'owner-agreed' })),
        deliverableAfterBrief: (key) => {
          const ds = proposedDeliverables(a.union().entries, key);
          const last = ds[ds.length - 1];
          if (!last) return 'open';
          const st = deliverableState(a.union().entries, key, last.deliverableId);
          return st === 'done' ? 'met' : st === 'closed' ? 'missed' : 'open';
        },
        grade: (g) => { featureEvidence.record('projectMomentum.purposeReview', { kind: 'outcome', outcome: g.outcome, reason: g.decisionPoint, subject: g.subjectRef.slice(0, 200) }); },
      }),
      // Amendment ask 4: observe mode's side-by-side comparison with the prototype's verdict files (read only).
      prototypeComparisonExtension({ reader: () => prototypeReader(), zone: () => (a.config as { timezone?: string })?.timezone || 'America/Los_Angeles' }),
      attributionJobExtension({
        details, standingSessionBound: () => { const k = cfg().standingProjectKey; return !!k && !!localSessionFor(k); },
        // The adjudicator gets the linked message and the cited work only, never either model reading (§5).
        sendAdjudicationRequest: (adjudicator, items) => note(`purpose-adjudication-${adjudicator}`, `Please adjudicate ${items.length} sampled requester assignment(s) through POST /work/projects/momentum/purpose/adjudications: ${items.map((i) => i.subjectRef).join(', ').slice(0, 600)}`),
      }),
    ];
  }

  // The bearer operations the routes reach through the hub (§5, §7, §8, §10).
  const writeEpoch = () => epochNow();
  const prototypeDir = () => a.liveConfig.get<string | undefined>('projectMomentum.purposeReview.retirePrototypeDir', undefined) ?? null;
  purposeReviewHub.register({ routeOps: {
    recordAdjudication: (b) => recordAdjudication(a.union().entries, b, write, Date.now(), writeEpoch()),
    attribution: () => attributionSummary(a.union().entries, (key, ref) => { const st = (purposeReviewHub.replyLink() as unknown as { stamps?: (f: { conversationKey?: string }) => Array<{ outgoingMessageId: string; path: string }> } | null)?.stamps?.({ conversationKey: key }) ?? []; const id = ref.startsWith('msg:') ? ref.slice(4) : ref; const x = st.find((y) => y.outgoingMessageId === id); return x ? { path: x.path, linkedText: '', citedWork: '' } : null; }, Date.now()),
    ownerAssessment: (b) => {
      const key = String(b.conversationKey ?? ''); const slotId = String(b.slotId ?? ''); const agreed = b.agreed === true;
      if (!/^(telegram:\d{1,20}|app:[0-9a-f-]{36})$/.test(key) || !/^daily-\d{8}$|^window-\d{8}-\d{4}$/.test(slotId) || typeof b.agreed !== 'boolean' || typeof b.ownerMessageId !== 'string') return { status: 400, body: { error: 'bad-assessment', needs: 'conversationKey, slotId, agreed, ownerMessageId' } };
      const r = write({ type: 'purpose-outcome', conversationKey: key, keyParts: ['owner-assessment', slotId, String(b.ownerMessageId)], body: { subjectType: 'verdict', subjectRef: slotId, leaseEpoch: writeEpoch(), outcome: agreed ? 'owner-agreed' : 'owner-corrected', assessed: true, at: Date.now() } });
      return r.outcome === 'emitted' || r.outcome === 'accepted' ? { status: 202, body: { recorded: true } } : { status: 503, body: { error: 'not-recorded', outcome: r.outcome } };
    },
    mismatch: (b) => {
      const key = String(b.conversationKey ?? ''); const nodeId = String(b.nodeId ?? ''); const reason = String(b.reason ?? '');
      const fn = b.action === 'reraise' ? reraiseMismatch : b.action === 'accept' ? acceptMismatch : null;
      if (!fn) return { status: 400, body: { error: 'action must be accept or reraise' } };
      const res = fn(a.union().entries, key, nodeId, reason, writeEpoch(), Date.now()) as { ok?: boolean; body?: Record<string, unknown>; refused?: string; reason?: string };
      if (!res.body || res.ok === false) return { status: 409, body: { error: res.refused ?? res.reason ?? 'refused' } };
      const r = write({ type: 'purpose-tree-mismatch', conversationKey: key, keyParts: [nodeId, String(b.action), String(Date.now())], body: res.body });
      return r.outcome === 'emitted' || r.outcome === 'accepted' ? { status: 202, body: { recorded: true } } : { status: 503, body: { error: 'not-recorded', outcome: r.outcome } };
    },
    cutover: async () => {
      const out = await runCutover({ entries: a.union().entries, configuredDir: a.liveConfig.get<string | undefined>('projectMomentum.purposeReview.dir', undefined) ?? null, dispatchDir: purposeDispatchDirFor(a.stateDir), observeDir: purposeObserveDirFor(a.stateDir), prototypeDir: prototypeDir(), ...(() => { const c = prototypeComparison(); return { prototypeVerdictsDir: c.dir, prototypeVerdictsRequired: c.required, prototypeComparisonWaived: c.waived }; })(), now: Date.now() }, {
        renderInto: async (dir, slotId) => {
          const slot = a.union().entries.map((e) => e.data.body as Record<string, unknown>).find((x) => x.slotId === slotId && x.state === 'complete');
          if (!slot || typeof slot.folderDate !== 'string') return { outcome: 'no-slot' };
          return publishFolder(dir, slot.folderDate, renderFolder({ slotId, projects: renderProjects(slotId) }), Number(slot.at));
        },
        write, setConfig: (p, v) => { if (!a.liveConfigSet) throw new Error('no-config-writer'); a.liveConfigSet(p, v); }, cosNote: (r, t) => momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.cutover', primary: 'Cut the purpose review over to dispatch', fallback: t, reason: r, impact: 'The review stays in observe mode.' }, r),
      });
      return out.ok ? { status: 200, body: out as unknown as Record<string, unknown> } : { status: 409, body: out as unknown as Record<string, unknown> };
    },
    rollback: (b) => {
      const out = runRollback({ entries: a.union().entries, prototypeDir: prototypeDir(), archived: b.archived === true, now: Date.now() }, { write, setConfig: (p, v) => { if (!a.liveConfigSet) throw new Error('no-config-writer'); a.liveConfigSet(p, v); } });
      return { status: 200, body: out as unknown as Record<string, unknown> };
    },
  } });
  purposeReviewHub.register({ coverage, prePushReading: (tmux) => readWorktrees(true, tmux) });
  const suspendedNodes = (key: string): ReadonlySet<string> => (gateOpen() ? new Set(treeSuspended(a.union().entries, key, Date.now(), effectiveMode(modeNow(), posture()))) : new Set());
  return { service, coverage, readWorktrees, suspendedNodes, stop: () => { clearInterval(tick); reply.stop(); } };
}
