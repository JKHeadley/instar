/**
 * Server wiring for the trust journey's account path (stage 0 part B): builds the store on the
 * right sink, the direct-chat ports, the per-change appliers (each re-checks the proof for its exact
 * change), the change-log writer and the load-time proof check. Routes reach it as
 * `ctx.trustAccountPath`.
 */
import fs from 'node:fs';
import { SafeFsExecutor } from '../SafeFsExecutor.js';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { AdaptiveTrust } from '../AdaptiveTrust.js';
import type { AutonomyProfileManager } from '../AutonomyProfileManager.js';
import type { TrustRecovery } from '../TrustRecovery.js';
import type { OperationMutability, TrustLevel } from '../ExternalOperationGate.js';
import type { AutonomyProfileLevel } from '../types.js';
import {
  APPROVABLE_CONFIG_PATCH_KEYS, boardPolicyRaises, configPatchRaises, isKnownTrustLevel, isTrustLevelRaise, mergedConfigValue, profileRaises,
  proofCovers, proposalHashOf, slackRoleRaises, type OperatorProof,
} from '../TrustRaiseGuard.js';
import { AccountPathService, proofSubject, type DeviceDirectory, type DirectChatPort, type ProposeResult, type ReceiptOutcome } from './AccountPathService.js';
import { LocalFileTrustSink, TrustJourneyStore, TRUST_JOURNEY_STORE_KEY, TRUST_GRANT_RECORD_KIND, type TrustChange, type TrustRecord, type TrustRecordSink } from './TrustJourneyStore.js';
import { checkTrustProfileAgainstLog, TrustChangeLogWriter, type Narrowed } from './proofCheck.js';
import { decideAdmission, type AdmissionDecision } from './admission.js';
import { TrustOutcomeLog } from './TrustOutcomeLog.js';
import { planLegacyImport, writeLegacyKindsFile } from './legacyImport.js';
import { deriveEffect, pairedThreadlineApprovalScope, POOLED_THREADLINE_SEND_SERVICE, requiresOwnerProofForSameLevelGrant, standingGrantRepositories, trustGrantProofSubject, type DerivedEffect } from '../../data/effect-kinds.js';
import type { AdapterKind, Receipt } from './accountPath.js';
import type { PrDescriptionApprovalRecord, PrDescriptionReadbackRecord } from './TrustJourneyStore.js';
import {
  bodyOnlyUpdate, bodySha, descriptionTarget, diffCardHeader, escapedTitle, fitDiffCard, headerForEscapedTitle, readLivePullRequest,
  tooLargeChangeMessage, BASELINE_CHANGED, BASELINE_TAKEN, NO_CHANGE, BASELINE_UNREADABLE_NO_ACCESS, BASELINE_UNREADABLE_TRY_AGAIN, DIFF_CARD_FOOTER, PR_READ_BUDGET_LOCAL_MS,
  type DescriptionTarget, type LivePullRequest, type LiveRead,
} from './prDescriptionDiff.js';

/** A second dispatch against a baseline another dispatch on the same pull request used this recently is refused (section 3). */
export const BASELINE_TAKEN_WINDOW_MS = 15 * 60_000;
/** A live read given less time than this is not started: the call answers try-again instead. */
const MIN_READ_MS = 250;

/** bound-board-policy-approval row 2: the card text's hash, bound into the change. */
const sha256Hex = (s: string): string => createHash('sha256').update(s).digest('hex');

/** The journal-backed sink: every record goes through the replicated emitter and is awaited durable. */
export function journalSink(deps: {
  emit: (recordKey: string, build: (hlc: unknown, origin: string) => Record<string, unknown> | null) => { outcome: string; seq?: number };
  awaitDurable: (seq: number) => Promise<unknown>;
  loadUnion: () => Array<{ recordKey: string; data: Record<string, unknown> }>;
}): TrustRecordSink {
  return {
    description: `replicated store ${TRUST_JOURNEY_STORE_KEY} (${TRUST_GRANT_RECORD_KIND})`,
    async append(recordKey, rec) {
      const r = deps.emit(recordKey, (hlc, origin) => ({ ...rec, recordKey, hlc, op: 'put', origin }));
      if (r.outcome !== 'emitted' || r.seq === undefined) return false; // a no-op is a failed write
      try { await deps.awaitDurable(r.seq); return true; } catch { return false; } // @silent-fallback-ok: false refuses the action
    },
    loadAll() {
      return deps.loadUnion().map(({ recordKey, data }) => ({ ...data, recordKey }) as unknown as TrustRecord);
    },
  };
}

export interface TrustJourneyRuntimeDeps {
  stateDir: string;
  configPath: string;
  runtimeConfig: Record<string, unknown>;
  installationId: string;
  sink?: TrustRecordSink;
  /** Where outcome rows go (the `trustJourneyOutcomes` store); absent uses a local file. */
  outcomeSink?: TrustRecordSink;
  adaptiveTrust: AdaptiveTrust | null;
  autonomyManager: AutonomyProfileManager | null;
  trustRecovery: TrustRecovery | null;
  telegram: { sendOwnerDirect(text: string, replyTo?: number): Promise<{ messageId: number } | null>; getOwnerUserId(): number | undefined } | null;
  slack: { openDm(userId: string): Promise<string | null>; post(channel: string, text: string, threadTs?: string): Promise<string | null> } | null;
  slackOwnerUserId: () => string | null;
  slackRole?: (mode: 'register' | 'approve', slackUserId: string, displayName: string, role: string) => Promise<void>;
  boardPolicy?: { current(): string; set(policy: string, proof: OperatorProof): Promise<boolean> };
  /**
   * docs/specs/bound-board-policy-approval.md: the Work Board side of the bound approval. `check` is the exact-cohort
   * and base check (rows 1, 3); `apply` writes the bound record durably and reports whether it is in force (row 4);
   * `voidConsumption` writes the void record (row 9); `rebuild` builds a fresh change from the live board (row 3 refresh).
   */
  boardPolicyBound?: import('./boundBoardPolicyPort.js').BoundPolicyPort;
  /** Is this machine the serving-lease holder (single machine: always true). */
  holdsLease: () => boolean;
  /** This machine's id (legacy grants apply on the machine whose gate config they reproduce). */
  machineId?: string;
  /** Inputs to the one-time legacy import (decision 9); absent skips the import. */
  legacyImport?: { gateEnabled: boolean; gateServices: string[]; readOnlyServices: string[]; logServices: () => string[]; mcpServers: () => string[]; alreadyImported: () => boolean; markImported: () => boolean };
  notifyOwner?: (text: string) => Promise<void>;
  log?: (event: string, detail: Record<string, unknown>) => void;
  /** CMT-2708: the server's GitHub read credential (githubRuntime.ts). Absent: no description diff card. */
  githubToken?: () => string | null;
  /** The `githubReader`: reads a live pull request within a deadline. Defaults to the GitHub REST read with `githubToken`. */
  githubReader?: (repository: string, prNumber: number, deadlineMs: number) => Promise<LiveRead>;
  /** Called after a description edit is recorded as dispatched, so the readback schedules it. */
  onDescriptionDispatch?: () => void;
  /** Called with each readback this runtime records itself (a dispatch-time read settling an earlier edit). */
  onDescriptionReadback?: (record: PrDescriptionReadbackRecord) => void;
}

/** One admission's options (CMT-2708). */
export interface AdmitOptions {
  /** Milliseconds the live description read may take; absent uses the local budget. */
  readBudgetMs?: number;
  /** The calling session: stored on a description dispatch as a delivery hint for the readback, with no authority. */
  caller?: string;
  /** When the call arrived, before any wait for the per-pull-request lock; the read budget counts from here. */
  startedAt?: number;
}

export interface TrustAccountPathRuntime {
  readonly store: TrustJourneyStore;
  readonly service: AccountPathService;
  /** Is this machine the serving-lease holder (only the holder decides approvals). */
  holdsLease(): boolean;
  /** The server binds its paired-device registry here once it exists (app-trust-approval). */
  bindDevices(devices: DeviceDirectory | null): void;
  propose(change: TrustChange): Promise<ProposeResult>;
  /** A receipt from an adapter's own inbound path on this machine. */
  ingest(r: Receipt): Promise<ReceiptOutcome>;
  /** Peer-committed records (the holder consumes receipts written elsewhere). */
  onPeerRecords(records: Array<{ recordKey: string; data: Record<string, unknown> }>): Promise<void>;
  checkAtLoad(): Promise<Narrowed[]>;
  /** Admission for one MCP tool call (decision 13): runs the ask when one is needed. */
  admit(toolName: string, toolInput: unknown, opts?: AdmitOptions): Promise<{ decision: AdmissionDecision; effect: DerivedEffect | null; ask?: ProposeResult }>;
  /** CMT-2708: reads a live pull request with the server's credential (the readback and readiness use it too). */
  readPullRequest(repository: string, prNumber: number, deadlineMs: number): Promise<LiveRead>;
  /** CMT-2708: the readback and readiness the server runs beside this runtime (bound at startup; absent in tests that do not need them). */
  prDescription: { readback?: import('./prDescriptionReadback.js').PrDescriptionReadback; readiness?: import('./prDescriptionReadiness.js').PrDescriptionReadiness };
  /** The one-time legacy import plus the hook's fallback file. */
  importLegacyAndWriteFallback(): Promise<{ imported: number; fileWritten: boolean; skipped?: string }>;
  /** bound-board-policy-approval: builds the exact-cohort change from the live board (absent where the board is not wired). */
  boundPolicy?: import('./boundBoardPolicyPort.js').BoundPolicyPort;
  /** A one-line notice to the owner's direct chat (bound-board-policy-approval row 11). */
  notifyOwner?(text: string): Promise<void>;
  /** Identity is checked separately at dispatch; this is the current operation policy revision. */
  threadlineStandingPolicyRevision?(pooled?: boolean): string | null;
}

/** An agent-supplied name, shown quoted so it can never read as the card's own words. */
/** bound-board-policy-approval row 9: the request window ceiling (a code constant; Identity may only shorten it). */
export const BOUND_TTL_CEILING_MS = 12 * 3_600_000;
/** Row 3: refreshes inside one window before a stale tap stops producing new cards. */
export const BOUND_REFRESH_MAX = 3;
/** Row 9: how often recovery looks at this machine's unfinished bound consumptions. */
export const BOUND_RECOVERY_TICK_MS = 60_000;

const q = (v: string) => `"${v.replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, 120)}"`;

/**
 * The card's lines, written by the server: every widening the change causes (computed from the real
 * settings, not from the request), then the exact change. Nothing is truncated: a change too large to
 * show whole is refused before a card is sent.
 */
export function summarizeChange(change: TrustChange, raises: string[] = []): string[] {
  const widen = raises.map((r) => `This would widen: ${r}`);
  switch (change.kind) {
    case 'trust-grant': {
      const words: Record<string, string> = { blocked: 'never do it', 'approve-always': 'ask you first every time', 'approve-first': 'ask you first', log: 'do it and keep it in your record', autonomous: 'just do it' };
      const repositories = standingGrantRepositories(change.service, change.operation);
      const pairedThreadline = pairedThreadlineApprovalScope(change.service, change.operation, change.level);
      const pooledThreadline = pairedThreadline && change.service === POOLED_THREADLINE_SEND_SERVICE;
      return [
        ...widen,
        `Change: ${change.operation} actions on ${q(change.service)}: ${words[change.level] ?? change.level}`,
        ...(pooledThreadline ? [
          'This permits ordinary sends on a machine pool when the separate Threadline send policy also allows them. During failover or a sync delay, a machine may still send using old permission even after you revoke the pairing or narrow the send policy. It can keep doing so until it sees the change or stops serving.',
        ] : []),
        ...(pairedThreadline && !pooledThreadline ? [
          "This lets this agent send ordinary messages without asking each time in existing threads with verified peers, including peers you pair later.",
        ] : []),
        ...(repositories.length ? [`Standing GitHub pull request permission is limited to ${repositories.join(', ')}.`] : []),
      ];
    }
    case 'autonomy-profile': return [...widen, `Change: switch the autonomy profile from ${change.from} to ${change.to}`];
    case 'trust-recovery': return [...widen, `Change: restore the trust level that incident ${q(change.incidentId)} lowered`];
    case 'slack-role': return [...widen, `Change: make Slack account ${q(change.displayName)} (${q(change.slackUserId)}) ${change.role}`];
    case 'board-policy': return [...widen, `Change: work board policy ${q(change.policy)}`];
    // The card's own words (row 2): the server wrote them, and their hash is in the change.
    case 'board-policy-bound': return change.cardText.split('\n').filter((l) => l.trim().length > 0);
    case 'config-patch': return [...widen, `Change: replace these settings exactly (whole sections are replaced): ${JSON.stringify(change.patch)}`];
    case 'one-action': return [`Do this once: ${q(change.toolName)} (${change.effectKind}) with exactly: ${change.input}`, 'It approves this one action only; the next one asks again.'];
    // CMT-2708: rebuilt from the stored entries and escaped title, exactly as first shown.
    case 'pr-description-diff': return [headerForEscapedTitle(change.prNumber, change.title, change.repository), ...change.entries, DIFF_CARD_FOOTER];
  }
}

/** Largest one-action input shown on a card (the card must fit whole in one message). */
export const MAX_ONE_ACTION_INPUT_CHARS = 2500;

/**
 * Card text for a tool input: JSON already escapes control characters; this also escapes the
 * characters that can reorder or hide text on screen (direction overrides, zero-width marks, line and
 * paragraph separators), so the card shows the call exactly as sent.
 */
export function escapeForCard(json: string): string {
  return json.replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** Telegram allows 4096 characters; the card must fit whole. */
export const MAX_CARD_SUMMARY_CHARS = 3000;

/**
 * The revision a config-patch card is bound to: the patched sections of the settings file AND the
 * machine (SEC-162). A card applied on another machine, after the lease moved, never matches.
 */
export function configRevisionFor(machineId: string | null, file: Record<string, unknown>, patch: Record<string, unknown>): string {
  return proposalHashOf({ machine: machineId, sections: Object.fromEntries(Object.keys(patch).sort().map((k) => [k, file[k] ?? null])) });
}

export function createTrustJourneyRuntime(d: TrustJourneyRuntimeDeps): TrustAccountPathRuntime {
  const sink = d.sink ?? new LocalFileTrustSink(path.join(d.stateDir, 'state', 'trust-journey.jsonl'));
  const store = new TrustJourneyStore(sink);
  const outcomes = new TrustOutcomeLog(d.outcomeSink ?? TrustOutcomeLog.localSink(d.stateDir));
  const writer = new TrustChangeLogWriter(store, (key) => d.log?.('trust-change-log-write-failed', { key }));
  // Every change goes to the durable log, and the hook's fallback file is rebuilt from the records
  // (spec 6a: "rebuilt from the grant records at boot and on every grant change").
  let refreshFallback: () => void = () => {};
  d.adaptiveTrust?.setChangeObserver((event, proof) => { writer.observe(event, proof); void writer.drain().then(() => refreshFallback()); });
  // The autonomy profile's switches join the same durable log (narrowings in the background; a
  // raise's record is written by its applier and awaited).
  d.autonomyManager?.setChangeObserver((from, to, proof) => {
    if (proof || from === to) return;
    void store.write('change', { changeId: `profile:${Date.now()}`, key: 'autonomy.profile', from, to, direction: profileRaises(from, to).length ? 'raise' : 'lower', source: 'route' });
  });

  const readFileConfig = (): Record<string, unknown> => {
    try { return JSON.parse(fs.readFileSync(d.configPath, 'utf8')); } catch { return {}; } // @silent-fallback-ok: an unreadable file compares as empty, so any widening still reads as a raise
  };
  const currentProfile = (): AutonomyProfileLevel | undefined => d.autonomyManager?.getProfile();
  /** The expected revision of a config change: a hash of exactly the sections it replaces, as they are now. */
  // SEC-162: the revision names this machine too. Settings are per machine, and a card is applied by
  // whichever machine holds the lease when the owner answers; if the lease moved, the new holder's
  // revision differs and nothing is written, even when its sections happen to match.
  const configRevision = (patch: Record<string, unknown>): string => configRevisionFor(d.machineId ?? null, readFileConfig(), patch);

  const raisesOf = (c: TrustChange): string[] => {
    switch (c.kind) {
      case 'trust-grant': {
        if (!d.adaptiveTrust || !isKnownTrustLevel(c.level)) return [];
        const cur = d.adaptiveTrust.getTrustLevel(c.service, c.operation).level;
        return (isTrustLevelRaise(cur, c.level as TrustLevel)
          || (cur === c.level && requiresOwnerProofForSameLevelGrant(c.service, c.operation, c.level))) ? [`${c.service} ${c.operation}: ${cur} → ${c.level}`] : [];
      }
      case 'autonomy-profile': {
        const cur = currentProfile();
        return cur && cur === c.from ? profileRaises(cur, c.to as AutonomyProfileLevel) : [];
      }
      case 'config-patch': return configPatchRaises(readFileConfig(), c.patch, currentProfile());
      case 'slack-role': return slackRoleRaises(c.role);
      case 'board-policy': return d.boardPolicy && c.policy === d.boardPolicy.current() ? [] : boardPolicyRaises(c.policy);
      case 'board-policy-bound': {
        // Row 1: a raise only while the board is running, the base is plain strict and the cohort is not empty.
        if (!d.boardPolicyBound || c.count <= 0 || c.count !== c.cohort.length) return [];
        if (sha256Hex(c.cardText) !== c.cardTextSha) return [];
        const k = d.boardPolicyBound.check(c);
        return k.ok ? [`starting ${c.count} waiting agent-only cards without asking each one`] : [];
      }
      case 'trust-recovery': return [`recovering trust after incident ${c.incidentId}`];
      case 'one-action': return [`doing ${c.toolName} once`];
      case 'pr-description-diff': return [`changing the description of pull request #${c.prNumber} once`];
    }
  };

  const ports: Partial<Record<AdapterKind, DirectChatPort>> = {};
  if (d.telegram) {
    const tg = d.telegram;
    ports.telegram = {
      async sendDirect(userId, text) {
        if (String(tg.getOwnerUserId() ?? '') !== userId) return null; // the only direct chat the bot sends to is the owner's
        const r = await tg.sendOwnerDirect(text);
        return r ? { chatId: userId, messageId: String(r.messageId) } : null;
      },
      async replyTo(_chatId, messageId, text) {
        const n = Number(messageId);
        if (!Number.isSafeInteger(n)) return false;
        return !!(await tg.sendOwnerDirect(text, n));
      },
    };
  }
  if (d.slack) {
    const sl = d.slack;
    ports.slack = {
      async sendDirect(userId, text) {
        const channel = await sl.openDm(userId);
        if (!channel) return null;
        // Slack would turn `<url|label>` into a hidden link: escape the card so it reads literally.
        const ts = await sl.post(channel, text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        return ts ? { chatId: channel, messageId: ts } : null;
      },
      async replyTo(chatId, messageId, text) { return !!(await sl.post(chatId, text, messageId)); },
    };
  }

  const approvedHow = (proof: OperatorProof) => (proof.kind === 'accepted-device' ? 'approved by the person on a paired device' : 'approved by the person in their direct chat');
  const requireProof = (c: TrustChange, proof: OperatorProof) => {
    if (!proofCovers(proof, proposalHashOf(proofSubject(c)))) throw new Error('the proof does not cover this exact change');
  };

  const apply = async (c: TrustChange, proof: OperatorProof): Promise<{ ok: boolean; detail?: string }> => {
    requireProof(c, proof);
    switch (c.kind) {
      case 'trust-grant': {
        if (!d.adaptiveTrust) return { ok: false, detail: 'trust settings are not available on this machine' };
        const prev = d.adaptiveTrust.getTrustLevel(c.service, c.operation as OperationMutability).level;
        d.adaptiveTrust.grantTrust(c.service, c.operation as OperationMutability, c.level as TrustLevel, approvedHow(proof), proof);
        if (await writer.drain()) return { ok: true };
        // Not durable: undo it, so what the person is told is true.
        d.adaptiveTrust.restoreFromCommittedLog(c.service, c.operation as OperationMutability, prev, 'the approved change could not be recorded');
        return { ok: false, detail: 'the change could not be recorded durably, so it was undone' };
      }
      case 'autonomy-profile': {
        if (!d.autonomyManager) return { ok: false, detail: 'autonomy settings are not available on this machine' };
        if (d.autonomyManager.getProfile() !== c.from) return { ok: false, detail: `the profile is now ${d.autonomyManager.getProfile()}, not ${c.from}` };
        d.autonomyManager.setProfile(c.to as AutonomyProfileLevel, approvedHow(proof), proof);
        const ok = (await store.write('change', { changeId: `profile:${Date.now()}`, key: 'autonomy.profile', from: c.from, to: c.to, direction: 'raise', consumptionId: proof.receiptRef, source: 'person' })).ok;
        if (ok) return { ok: true };
        d.autonomyManager.setProfile(c.from as AutonomyProfileLevel, 'the approved change could not be recorded'); // a narrowing back
        return { ok: false, detail: 'the change could not be recorded durably, so it was undone' };
      }
      case 'trust-recovery': {
        if (!d.trustRecovery) return { ok: false, detail: 'trust recovery is not available on this machine' };
        const r = d.trustRecovery.acceptRecovery(c.incidentId, proof);
        return r ? { ok: true } : { ok: false, detail: 'no open incident with that id' };
      }
      case 'config-patch': {
        // Recheck the expected revision (spec section 5, One transaction): a card approved after the
        // settings changed would otherwise apply over a later narrowing.
        if (c.basedOn !== configRevision(c.patch)) return { ok: false, detail: 'the settings changed after this request was sent, so it was not applied; the agent can send a fresh one' };
        const original = fs.existsSync(d.configPath) ? fs.readFileSync(d.configPath, 'utf8') : null;
        // Never rewrite a config file this build cannot read: that would replace every other setting.
        if (original !== null) { try { JSON.parse(original); } catch { return { ok: false, detail: 'the settings file could not be read, so nothing was changed' }; } }
        const runtimeBefore: Record<string, unknown> = {};
        const file = readFileConfig();
        for (const [k, v] of Object.entries(c.patch)) {
          if (!APPROVABLE_CONFIG_PATCH_KEYS.has(k)) return { ok: false, detail: `${k} is not an approvable setting` };
          runtimeBefore[k] = d.runtimeConfig[k];
          file[k] = mergedConfigValue(file[k], v);
          d.runtimeConfig[k] = mergedConfigValue(d.runtimeConfig[k], v);
        }
        fs.writeFileSync(d.configPath, JSON.stringify(file, null, 2) + '\n');
        const ok = (await store.write('change', { changeId: `config:${Date.now()}`, key: `config.${Object.keys(c.patch).join('+')}`, from: null, to: JSON.stringify(c.patch).slice(0, 2000), direction: 'raise', consumptionId: proof.receiptRef, source: 'person' })).ok;
        if (ok) return { ok: true, detail: 'some settings take effect at the next restart' };
        if (original !== null) fs.writeFileSync(d.configPath, original);
        else SafeFsExecutor.safeRmSync(d.configPath, { force: true, operation: 'trustJourney:undo-unrecorded-config-change' }); // there was no file before
        for (const [k, v] of Object.entries(runtimeBefore)) d.runtimeConfig[k] = v;
        return { ok: false, detail: 'the change could not be recorded durably, so it was undone' };
      }
      case 'slack-role': {
        if (!d.slackRole) return { ok: false, detail: 'Slack roles are not available on this machine' };
        await d.slackRole(c.mode, c.slackUserId, c.displayName, c.role);
        return { ok: true };
      }
      case 'board-policy': {
        if (!d.boardPolicy) return { ok: false, detail: 'the work board is not running' };
        // bound-board-policy-approval row 3: the plain kind can only narrow. Widening goes through the bound kind.
        if (c.policy !== 'every-agent-card') return { ok: false, detail: 'this kind of request can no longer widen the policy; a fresh card naming the exact cards is needed' };
        return (await d.boardPolicy.set(c.policy, proof)) ? { ok: true } : { ok: false, detail: 'the policy could not be saved' };
      }
      case 'board-policy-bound': {
        if (!d.boardPolicyBound) return { ok: false, detail: 'the work board is not running' };
        // Row 3: the same exact check again, immediately before release. A failure here writes nothing.
        const k = d.boardPolicyBound.check(c);
        if (!k.ok) return { ok: false, detail: 'cards changed before apply' };
        const consumption = store.consumption(proof.receiptRef);
        if (!consumption) return { ok: false, detail: 'the approval record could not be read back' };
        return d.boardPolicyBound.apply(c, { requestId: consumption.requestId, consumptionId: consumption.consumptionId });
      }
      case 'one-action': {
        // Recorded, not executed: the agent's retry of the identical call is admitted once (spec section 2, One use).
        // Expires like the card it answered (spec section 2, Expiry and resume): an unused approval does not live forever.
        const ttl = (() => { const v = (d.runtimeConfig.trustJourney as { cardTtlDays?: unknown } | undefined)?.cardTtlDays; return typeof v === 'number' && v > 0 && v <= 90 ? v : 7; })();
        const w = await store.write('action-approval', { approvalId: proof.receiptRef, actionIdentity: c.actionIdentity, consumptionId: proof.receiptRef, expiresAt: new Date(Date.now() + ttl * 86_400_000).toISOString() }, `tj:action-approval:${proof.receiptRef}`);
        return w.ok ? { ok: true, detail: 'the agent can now run that exact call once' } : { ok: false, detail: 'the approval could not be recorded durably' };
      }
      case 'pr-description-diff': {
        // Recorded, not executed (CMT-2708): its own record type, bound to the description it was shown against.
        const ttl = (() => { const v = (d.runtimeConfig.trustJourney as { cardTtlDays?: unknown } | undefined)?.cardTtlDays; return typeof v === 'number' && v > 0 && v <= 90 ? v : 7; })();
        const w = await store.write('pr-description-approval', { approvalId: proof.receiptRef, actionIdentity: c.actionIdentity, consumptionId: proof.receiptRef, expiresAt: new Date(Date.now() + ttl * 86_400_000).toISOString(), oldBodySha: c.oldBodySha, newBodySha: c.newBodySha }, `tj:pr-description-approval:${proof.receiptRef}`);
        return w.ok ? { ok: true, detail: 'the agent can now make that exact description change once, while the description still reads as shown' } : { ok: false, detail: 'the approval could not be recorded durably' };
      }
    }
  };

  const service = new AccountPathService({
    store,
    adapters: ports,
    ownerPlatformId: (a) => (a === 'telegram' ? (d.telegram?.getOwnerUserId() !== undefined ? String(d.telegram.getOwnerUserId()) : null) : d.slackOwnerUserId()),
    installationId: d.installationId,
    raisesOf,
    summarize: (c) => summarizeChange(c, raisesOf(c)),
    apply,
    cardTtlDays: () => {
      const v = (d.runtimeConfig.trustJourney as { cardTtlDays?: unknown } | undefined)?.cardTtlDays;
      return typeof v === 'number' && v > 0 && v <= 90 ? v : 7;
    },
    holdsLease: d.holdsLease,
    log: d.log,
    ...(d.boardPolicyBound ? { boundPolicy: {
      preflight: (c: TrustChange) => (c.kind === 'board-policy-bound' ? d.boardPolicyBound!.check(c) : { ok: true as const }),
      requestTtlMs: () => Math.min(Math.max(d.boardPolicyBound!.ttlMs(), 60_000), BOUND_TTL_CEILING_MS),
      machineId: d.machineId ?? 'self',
      onStale: (req) => refreshBound(req.requestId, req.expiresAt),
    } } : {}),
  });

  /**
   * Row 3: a stale tap is not consumed; the request is superseded and a fresh card is built from the live board.
   * After three refreshes inside one window the next stale tap is answered without a new card.
   */
  const refreshBound = async (requestId: string, expiresAt: string): Promise<string> => {
    const now = Date.now();
    const recent = store.allRequests().filter((r) => (r.change as { kind?: string } | undefined)?.kind === 'board-policy-bound'
      && r.status === 'superseded' && new Date(r.expiresAt).getTime() > now - BOUND_TTL_CEILING_MS);
    await store.write('request-status', { requestId, status: 'superseded', detail: 'cards changed before the tap; refreshed' });
    if (recent.length >= BOUND_REFRESH_MAX) return 'The waiting cards keep changing, so nothing was approved and no new card is sent for now. Agent cards keep asking one by one.';
    const fresh = d.boardPolicyBound?.rebuild() ?? null;
    if (!fresh) return 'The cards changed since this was shown, so nothing was approved. There are no waiting cards to start now.';
    const r = await service.propose(fresh);
    void expiresAt;
    return r.status === 'sent'
      ? 'The cards changed since this was shown, so nothing was approved. Here is the current list.'
      : 'The cards changed since this was shown, so nothing was approved. A fresh card could not be sent yet.';
  };

  const readPr = (repository: string, prNumber: number, deadlineMs: number): Promise<LiveRead> => (d.githubReader
    ? d.githubReader(repository, prNumber, deadlineMs)
    : readLivePullRequest(repository, prNumber, d.githubToken?.() ?? null, deadlineMs));

  /** Which description path a call is on (CMT-2708): a diff card (`edit`), or a small one-action edit's readback (`smallEdit`). */
  const descriptionEligibility = (toolName: string, toolInput: unknown) => {
    const effect = deriveEffect(toolName, toolInput);
    const rawInput = JSON.stringify(toolInput ?? {});
    const sentinel = !!toolInput && typeof toolInput === 'object' && ('_truncated' in (toolInput as object) || '_unserializable' in (toolInput as object));
    const uncardable = sentinel || !toolInput || typeof toolInput !== 'object' || Array.isArray(toolInput)
      || rawInput.length > MAX_ONE_ACTION_INPUT_CHARS || toolName.length > 120;
    const cardOn = (d.runtimeConfig.trustJourney as { prDescriptionCard?: unknown } | undefined)?.prDescriptionCard === true;
    return { rawInput, uncardable, edit: cardOn && uncardable ? bodyOnlyUpdate(effect, toolInput) : null, smallEdit: cardOn && !uncardable ? descriptionTarget(effect, toolInput) : null };
  };

  /** The in-process per-pull-request lock on the holder: admissions on one pull request run one at a time. */
  const prLocks = new Map<string, Promise<unknown>>();
  const withPullRequestLock = <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const prev = prLocks.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.then(() => undefined, () => undefined);
    prLocks.set(key, tail);
    void tail.then(() => { if (prLocks.get(key) === tail) prLocks.delete(key); });
    return run;
  };

  /** The approval's single resolution, under one immutable key: a dispatch and a void can never both win. */
  const resolveDescription = async (approval: PrDescriptionApprovalRecord, effect: DerivedEffect, edit: DescriptionTarget,
    outcome: 'dispatch' | 'void', caller: string | undefined, reason?: 'baseline-changed' | 'baseline-taken'): Promise<boolean> => {
    const w = await store.write('pr-description-resolution', {
      approvalId: approval.approvalId, outcome, ...(reason ? { reason } : {}), actionIdentity: effect.actionIdentity, repository: edit.repository,
      prNumber: edit.prNumber, oldBodySha: approval.oldBodySha, newBodySha: approval.newBodySha, ...(caller ? { caller } : {}),
    }, `tj:pr-description-resolution:${approval.approvalId}`);
    if (!w.ok) d.log?.('pr-description-resolution-not-recorded', { approvalId: approval.approvalId, outcome });
    return w.ok;
  };

  /** CMT-2708: the description diff card, with the most context that fits, or `too-large-change` saying how much fit. */
  const proposeDescriptionDiff = async (toolName: string, effect: DerivedEffect, edit: DescriptionTarget, pr: LivePullRequest, why?: string): Promise<ProposeResult> => {
    const fit = fitDiffCard(pr.body, edit.body, diffCardHeader(edit.prNumber, pr.title, edit.repository), MAX_CARD_SUMMARY_CHARS);
    if (!fit.ok) return { status: 'too-large-change', message: tooLargeChangeMessage(fit) };
    const ask = await service.propose({
      kind: 'pr-description-diff', actionIdentity: effect.actionIdentity, toolName, effectKind: effect.kind, repository: edit.repository,
      prNumber: edit.prNumber, title: escapedTitle(pr.title), oldBodySha: bodySha(pr.body), newBodySha: bodySha(edit.body), entries: fit.entries,
    });
    if (ask.status === 'too-large') return { status: 'too-large-change', message: ask.message };
    return why ? { ...ask, message: [why, 'message' in ask ? ask.message : undefined].filter(Boolean).join(' ') } as ProposeResult : ask;
  };

  /**
   * Split edits (section 3): a dispatch-time read that already shows an earlier unsettled edit's new text on
   * this pull request settles it as `match`. Seeing its old text is not final (the write may still land), so
   * polling continues.
   */
  const settleEarlierDescriptionEdits = async (edit: DescriptionTarget, liveSha: string, currentApprovalId: string): Promise<void> => {
    for (const x of store.pendingDescriptionReadbacks()) {
      if (x.approvalId === currentApprovalId || x.prNumber !== edit.prNumber || x.repository.toLowerCase() !== edit.repository.toLowerCase() || x.newBodySha !== liveSha) continue;
      const rec = { approvalId: x.approvalId, prNumber: x.prNumber, repository: x.repository, result: 'match' as const, observedSha: liveSha };
      const w = await store.write('pr-description-readback', rec, `tj:pr-description-readback:${x.approvalId}`);
      if (w.ok) d.onDescriptionReadback?.({ ...rec, at: new Date().toISOString() });
    }
  };

  /** True when another approval's dispatch on this pull request was made from this baseline within the last 15 minutes. */
  const baselineTaken = (edit: DescriptionTarget, baselineSha: string, exceptApprovalId: string | null): boolean =>
    store.dispatchesOn(edit.repository, edit.prNumber).some((x) => x.approvalId !== exceptApprovalId
      && x.oldBodySha === baselineSha && Date.now() - Date.parse(x.at) < BASELINE_TAKEN_WINDOW_MS);

  const admitInner = async (toolName: string, toolInput: unknown, opts: AdmitOptions): Promise<{ decision: AdmissionDecision; effect: DerivedEffect | null; ask?: ProposeResult }> => {
      const started = opts.startedAt ?? Date.now();
      const effect = deriveEffect(toolName, toolInput);
      const { rawInput, uncardable, edit, smallEdit } = descriptionEligibility(toolName, toolInput);
      const self = d.machineId ?? 'self';
      // CMT-2708: only the lease holder reads the live description, once; that read serves the card, the
      // baseline check and the readback. A non-holder reads nothing and forwards as today.
      let live: LiveRead | null = null;
      let pending: PrDescriptionApprovalRecord | null = null;
      let baselineMatches = false;
      // Time spent waiting for the per-pull-request lock counts against the read budget: a call whose budget
      // is already spent reads nothing and voids nothing, so it cannot outlive the hook's own abort.
      let budgetSpent = false;
      // A blocked kind answers first, as today: no read, no void, no card.
      const blockedNow = !!effect && ['write', 'modify', 'delete'].includes(effect.operation)
        && d.adaptiveTrust?.getTrustLevel(effect.service, effect.operation as OperationMutability).level === 'blocked';
      if (edit && effect && !blockedNow && d.holdsLease()) {
        const remaining = (opts.readBudgetMs ?? PR_READ_BUDGET_LOCAL_MS) - (Date.now() - started);
        if (remaining < MIN_READ_MS) budgetSpent = true;
        else {
          live = await readPr(edit.repository, edit.prNumber, remaining);
          pending = store.unusedDescriptionApproval(effect.actionIdentity);
          baselineMatches = !!pending && live.ok && bodySha(live.pr.body) === pending.oldBodySha;
        }
      }
      const decision = decideAdmission({
        effect,
        unchangedLegacy: (kind) => {
          if (effect?.floor.length) return false;
          // The PR create action used the legacy modify policy before its operation was corrected.
          // An explicit write decision takes over, while a prior block still takes precedence.
          if (effect?.matched && effect.action === 'github_create_pull_request') {
            const priorKind = `${effect.service}.modify`;
            return !store.lastChange(kind) && !store.hasUnreadableHistory(kind) && !store.hasUnreadableHistory(priorKind)
              && d.adaptiveTrust?.getTrustLevel(effect.service, 'write').level !== 'blocked'
              && d.adaptiveTrust?.getTrustLevel(effect.service, 'modify').level !== 'blocked'
              && store.legacyUnchanged(priorKind, self);
          }
          return store.legacyUnchanged(kind, self);
        },
        provenLevel: (kind) => {
          const [service, op] = [kind.slice(0, kind.lastIndexOf('.')), kind.slice(kind.lastIndexOf('.') + 1)];
          if (!d.adaptiveTrust || !['write', 'modify', 'delete'].includes(op)) return null;
          const last = store.lastChange(kind);
          if (!last) return null; // decision 10: no recorded grant means "Ask me first"
          const level = d.adaptiveTrust.getTrustLevel(service, op as OperationMutability).level;
          if (effect?.matched && requiresOwnerProofForSameLevelGrant(service, op, level)) {
            if (isTrustLevelRaise(last.to as TrustLevel, level)) return null;
            const receipt = last.consumptionId ? store.consumption(last.consumptionId) : null;
            const expected = proposalHashOf(trustGrantProofSubject(service, op, last.to));
            if (receipt?.principal !== 'owner' || receipt.proposalHash !== expected) return null;
          }
          return level;
        },
        unreadableHistory: (kind) => store.hasUnreadableHistory(kind),
        // An input the card cannot show exactly (too large, not an object, or a stand-in the hook sent)
        // can never be approved once: every such call would share one identity.
        // A description approval counts only on a baseline match, and is consulted before the uncardable
        // rule (CMT-2708), so every check above it in decideAdmission keeps its order and answers first.
        unusedApproval: (id) => (edit ? (baselineMatches && pending && id === pending.actionIdentity ? { approvalId: pending.approvalId } : null)
          : uncardable ? null : store.unusedActionApproval(id)),
        currentLevel: (kind) => {
          const i = kind.lastIndexOf('.');
          const op = kind.slice(i + 1);
          if (!d.adaptiveTrust || !['read', 'write', 'modify', 'delete'].includes(op)) return null;
          const service = kind.slice(0, i);
          if (effect?.matched && effect.action === 'github_create_pull_request'
            && d.adaptiveTrust.getTrustLevel(service, 'modify').level === 'blocked') return 'blocked';
          return d.adaptiveTrust.getTrustLevel(service, op as OperationMutability).level;
        },
      });
      // Decision 13: only the serving-lease holder admits a governed effect; elsewhere it waits.
      if (decision.verdict !== 'not-gated' && (decision.verdict !== 'legacy' || effect?.standingRepository) && !d.holdsLease()) {
        return { decision: { verdict: 'ask', why: 'holder-unreachable' }, effect };
      }
      if (decision.verdict === 'proceed-once' && effect && edit && pending && live?.ok) {
        // The read was asynchronous: a lease lost meanwhile writes nothing.
        if (!d.holdsLease()) return { decision: { verdict: 'ask', why: 'holder-unreachable' }, effect };
        const liveSha = bodySha(live.pr.body);
        // One dispatch per baseline: another approval's dispatch on this pull request used this baseline recently.
        if (baselineTaken(edit, pending.oldBodySha, pending.approvalId)) {
          // Voided, and no fresh card: it would be the same card against the same description.
          await resolveDescription(pending, effect, edit, 'void', opts.caller, 'baseline-taken');
          return { decision: { verdict: 'ask', why: 'no-grant' }, effect, ask: { status: 'baseline-taken', message: BASELINE_TAKEN } };
        }
        if (!(await resolveDescription(pending, effect, edit, 'dispatch', opts.caller))) return { decision: { verdict: 'ask', why: 'no-grant' }, effect };
        await settleEarlierDescriptionEdits(edit, liveSha, pending.approvalId);
        d.onDescriptionDispatch?.();
      } else if (decision.verdict === 'proceed-once' && effect) {
        // A small description edit's readback target is written first; it is read only once the dispatch is durable.
        if (smallEdit) {
          const t = await store.write('pr-description-target', { approvalId: decision.approvalId, actionIdentity: effect.actionIdentity, repository: smallEdit.repository,
            prNumber: smallEdit.prNumber, newBodySha: bodySha(smallEdit.body), ...(opts.caller ? { caller: opts.caller } : {}) }, `tj:pr-description-target:${decision.approvalId}`);
          // Already present (a crash between the two writes earlier) is harmless: the same target is dispatched now.
          if (!t.ok) d.log?.('pr-description-target-not-written', { approvalId: decision.approvalId });
        }
        // One use: the dispatch is recorded before the call is admitted; a second identical call asks again.
        const w = await store.write('dispatch', { approvalId: decision.approvalId, actionIdentity: effect.actionIdentity }, `tj:dispatch:${decision.approvalId}`);
        if (!w.ok) return { decision: { verdict: 'ask', why: 'no-grant' }, effect };
        if (smallEdit) d.onDescriptionDispatch?.();
      }
      if ((decision.verdict === 'proceed' || decision.verdict === 'proceed-once') && effect) {
        // Section 4: every governed effect the holder admits gets an outcome row, "not yet checked".
        const ok = await outcomes.admitted({ kind: effect.kind, actionIdentity: effect.actionIdentity, person: 'owner', machine: d.machineId ?? 'self', via: decision.verdict === 'proceed' ? 'grant' : 'approved-once' });
        if (!ok) d.log?.('trust-outcome-write-failed', { kind: effect.kind });
      }
      if (decision.verdict === 'ask' && effect) {
        if (edit && budgetSpent) return { decision, effect, ask: { status: 'baseline-unreadable', message: BASELINE_UNREADABLE_TRY_AGAIN } };
        if (edit && live) {
          if (!live.ok) return { decision, effect, ask: { status: 'baseline-unreadable', message: live.why === 'failed' ? BASELINE_UNREADABLE_TRY_AGAIN : BASELINE_UNREADABLE_NO_ACCESS } };
          const liveSha = bodySha(live.pr.body);
          if (liveSha === bodySha(edit.body)) return { decision, effect, ask: { status: 'no-change', message: NO_CHANGE } };
          // A card against a description another approved edit was just made from would be spent on nothing.
          if (baselineTaken(edit, liveSha, pending?.approvalId ?? null)) return { decision, effect, ask: { status: 'baseline-taken', message: BASELINE_TAKEN } };
          // An unused approval made against an earlier description is voided before a fresh card.
          let why: string | undefined;
          if (pending && pending.oldBodySha !== bodySha(live.pr.body)) {
            if (!d.holdsLease()) return { decision: { verdict: 'ask', why: 'holder-unreachable' }, effect };
            await resolveDescription(pending, effect, edit, 'void', opts.caller, 'baseline-changed');
            why = BASELINE_CHANGED;
          }
          return { decision, effect, ask: await proposeDescriptionDiff(toolName, effect, edit, live.pr, why) };
        }
        if (uncardable) return { decision, effect, ask: { status: 'too-large', message: 'This call cannot be shown exactly on a card (too large, or not a plain set of fields), so it cannot be approved once; the person can set the kind instead.' } as ProposeResult };
        const ask = await service.propose({ kind: 'one-action', actionIdentity: effect.actionIdentity, toolName, effectKind: effect.kind, input: escapeForCard(rawInput) });
        return { decision, effect, ask };
      }
      return { decision, effect };
    };


  const runtime: TrustAccountPathRuntime = {
    store,
    service,
    ...(d.boardPolicyBound ? { boundPolicy: d.boardPolicyBound } : {}),
    ...(d.notifyOwner ? { notifyOwner: d.notifyOwner } : {}),
    holdsLease: () => d.holdsLease(),
    bindDevices: (devices) => service.bindDevices(devices),
    propose: async (c) => {
      // SEC-162: settings are per machine, and an approval is applied on the lease holder (the only
      // machine that consumes receipts). A settings card asked elsewhere would change the wrong machine.
      if (c.kind === 'config-patch' && !d.holdsLease()) {
        return { status: 'other-machine', message: 'This machine does not take approvals, and an approved change would be made on the lead machine instead of this one. Ask for this change on the lead machine.' };
      }
      return service.propose(c.kind === 'config-patch' ? { ...c, basedOn: configRevision(c.patch) } : c);
    },
    async ingest(r) {
      if (!service.claims(r)) return 'not-for-us';
      if (d.holdsLease()) return service.onReceipt(r);
      // SEC-088: not the holder. A receipt this machine wrote would reach the holder as a record whose
      // every field is this machine's word, and a compromised paired machine could write the owner's
      // "approve" that way. So nothing is handed over: the owner is told to send the reply again,
      // and the holder (which polls the chat itself) sees it first-hand.
      return service.onReceiptAwayFromHolder(r);
    },
    async onPeerRecords(records) {
      store.applyCommitted(records);
      if (!d.holdsLease()) return;
      for (const { data } of records) {
        if (data.recordType !== 'receipt') continue;
        const r = data as unknown as Receipt;
        if (store.receiptConsumed(r.uniqueKey)) continue;
        // SEC-088: a receipt replicated from a peer is that peer's claim, never the owner's reply.
        // It approves nothing and accepts nothing; only a receipt this machine's own adapter
        // received (ingest above, as the holder) does.
        d.log?.('trust-peer-receipt-ignored', { uniqueKey: r.uniqueKey, adapter: r.adapter, receivedBy: (data as { receivedBy?: unknown }).receivedBy ?? null });
      }
    },
    readPullRequest: (repository, prNumber, deadlineMs) => readPr(repository, prNumber, deadlineMs),
    prDescription: {},
    async admit(toolName, toolInput, opts = {}) {
      // CMT-2708: description admissions on the holder are serialized per pull request, from the
      // dispatch-time read to the resolution write.
      const pre = descriptionEligibility(toolName, toolInput);
      if (pre.edit && d.holdsLease()) {
        const queued = { ...opts, startedAt: opts.startedAt ?? Date.now() };
        return withPullRequestLock(`${pre.edit.repository.toLowerCase()}#${pre.edit.prNumber}`, () => admitInner(toolName, toolInput, queued));
      }
      return admitInner(toolName, toolInput, opts);
    },
    async importLegacyAndWriteFallback() {
      const li = d.legacyImport;
      let imported = 0;
      if (li && !li.alreadyImported()) {
        const plan = planLegacyImport({
          gateEnabled: li.gateEnabled, gateServices: li.gateServices, readOnlyServices: li.readOnlyServices,
          // A joining machine imports only kinds still unchanged-legacy somewhere (decision 9).
          logServices: li.logServices(), mcpServers: li.mcpServers(), existingKeys: store.unchangedLegacyKeys(),
          // A record from another machine means this is not the first import, even if none is unchanged now.
          othersImported: store.legacyKeys().some((k) => store.legacyGrants(k).some((g) => g.machine !== (d.machineId ?? 'self'))),
        });
        const self0 = d.machineId ?? 'self';
        for (const g of plan.grants) {
          // A record this machine already wrote (an import that stopped part-way) counts as done.
          if (store.legacyGrants(g.key).some((x) => x.machine === self0)) continue;
          const w = await store.write('legacy-grant', { key: g.key, machine: self0, behaviour: g.behaviour, afterChange: store.lastChange(g.key)?.changeId ?? null }, `tj:legacy:${self0}:${g.key}`);
          if (!w.ok) return { imported, fileWritten: false, skipped: 'a legacy grant could not be recorded; the import will run again at the next start' };
          imported++;
        }
        if (!li.markImported()) return { imported, fileWritten: false, skipped: 'the import marker could not be saved' };
      }
      const self = d.machineId ?? 'self';
      const legacyKinds = store.legacyKeys().filter((k) => store.legacyUnchanged(k, self));
      const fileWritten = writeLegacyKindsFile(d.stateDir, {
        generatedAt: new Date().toISOString(),
        legacyKinds: legacyKinds.sort(),
        readToolNames: [],
      });
      return { imported, fileWritten };
    },
    threadlineStandingPolicyRevision(pooled = false) {
      if (!d.holdsLease() || !d.adaptiveTrust) return null;
      const services = pooled ? ['threadline', POOLED_THREADLINE_SEND_SERVICE] : ['threadline'];
      const revisions: string[] = [];
      for (const service of services) {
        const kind = `${service}.modify`;
        if (store.hasUnreadableHistory(kind)) return null;
        const entry = d.adaptiveTrust.getTrustLevel(service, 'modify');
        if (!pairedThreadlineApprovalScope(service, 'modify', entry.level)) return null;
        const last = store.lastChange(kind);
        if (!last || last.to !== entry.level || !last.consumptionId) return null;
        const proof = store.consumption(last.consumptionId);
        const expected = proposalHashOf(trustGrantProofSubject(service, 'modify', last.to));
        if (proof?.principal !== 'owner' || proof.proposalHash !== expected) return null;
        revisions.push(JSON.stringify([entry.level, entry.changedAt, last.changeId]));
      }
      return JSON.stringify(revisions);
    },
    async checkAtLoad() {
      if (!d.adaptiveTrust && !d.autonomyManager) return [];
      // Corrupt state (spec 6a): the stored profile could not be read, so every setting and
      // restriction is rebuilt from the committed change log before anything is admitted. A raise
      // with no recorded approval falls back to where it came from; a key whose history this build
      // cannot read is unavailable (blocked), never merely "Ask me first".
      const rebuilt: Narrowed[] = [];
      if (d.adaptiveTrust?.corruptAtLoad) {
        const keys = new Set(store.changeLog().map((c) => c.key));
        for (const key of keys) {
          const i = key.lastIndexOf('.');
          const service = key.slice(0, i), op = key.slice(i + 1);
          if (!['read', 'write', 'modify', 'delete'].includes(op)) continue;
          const last = store.lastChange(key)!;
          const unproven = last.direction === 'raise' && !(last.consumptionId && store.consumption(last.consumptionId));
          const level = (store.hasUnreadableHistory(key) ? 'blocked' : unproven ? (last.from ?? 'approve-always') : last.to) as TrustLevel;
          d.adaptiveTrust.applyCommittedLevel(service, op as OperationMutability, level, 'rebuilt from the committed change log after the stored settings could not be read');
          rebuilt.push({ key, from: 'unreadable', to: level, why: 'the stored settings could not be read' });
        }
        d.log?.('trust-profile-rebuilt', { keys: rebuilt.length });
      }
      const narrowed = d.adaptiveTrust ? [...rebuilt, ...checkTrustProfileAgainstLog(d.adaptiveTrust, store)] : [];
      // The autonomy profile: wider than its last committed switch, or a raise with no recorded approval.
      const lp = store.lastChange('autonomy.profile');
      const cur = d.autonomyManager?.getProfile();
      if (d.autonomyManager && lp && cur) {
        const unproven = lp.direction === 'raise' && !(lp.consumptionId && store.consumption(lp.consumptionId));
        const target = (unproven ? lp.from : lp.to) as AutonomyProfileLevel | null;
        if (target && profileRaises(target, cur).length > 0) {
          d.autonomyManager.setProfile(target, 'proof check at load: restored to the last approved profile');
          narrowed.push({ key: 'autonomy.profile', from: cur, to: target, why: unproven ? 'the last raise has no recorded approval' : 'the stored profile is wider than the last committed switch' });
        }
      }
      if (narrowed.length && d.notifyOwner) {
        await d.notifyOwner(`I restored ${narrowed.length === 1 ? 'one trust setting' : `${narrowed.length} trust settings`} to the last level you approved, because the stored value did not match the record: ${narrowed.map((n) => `${n.key} (${n.from} → ${n.to})`).join(', ')}. Nothing was widened.`).catch(() => {});
      }
      return narrowed;
    },
  };
  refreshFallback = () => { void runtime.importLegacyAndWriteFallback().catch(() => {}); };
  // ── bound board-policy approval: upgrade closure and recovery (rows 3 and 9) ──
  if (d.boardPolicyBound && d.holdsLease()) {
    // Row 3: the plain kind can only narrow now; an open plain request that would widen is closed at upgrade.
    for (const r of store.openRequests()) {
      const ch = r.change as { kind?: string; policy?: string } | undefined;
      if (ch?.kind === 'board-policy' && ch.policy !== 'every-agent-card') {
        void store.write('request-status', { requestId: r.requestId, status: 'superseded', detail: 'replaced by a bound request' });
      }
    }
  }
  let recovering = false;
  const recoverBound = async (): Promise<void> => {
    if (!d.boardPolicyBound || recovering) return;
    recovering = true;
    try { await recoverBoundOnce(); } finally { recovering = false; }
  };
  const recoverBoundOnce = async (): Promise<void> => {
    if (!d.boardPolicyBound) return;
    const self = d.machineId ?? 'self';
    for (const c of store.consumptionsWithoutOutcome()) {
      if (c.machine !== self || !c.recoverBy) continue;
      const req = store.request(c.requestId);
      const ch = req?.change as TrustChange | undefined;
      if (!req || ch?.kind !== 'board-policy-bound') continue;
      if (service.isInFlight(c.requestId)) continue;
      let outcome: { ok: boolean; detail?: string };
      let cancelled = false;
      if (d.boardPolicyBound.hasBound(c.consumptionId)) {
        outcome = d.boardPolicyBound.inForce(c.consumptionId)
          ? { ok: true, detail: 'recovered: the approval record was already saved' }
          : { ok: false, detail: 'saved, but superseded by a newer board setting' };
      }
      else if (Date.now() < new Date(c.recoverBy).getTime()) {
        const k = d.boardPolicyBound.check(ch);
        if (!k.ok) continue; // retried on the next tick until the deadline
        outcome = await d.boardPolicyBound.apply(ch, { requestId: c.requestId, consumptionId: c.consumptionId });
        if (!outcome.ok) continue;
      } else {
        if (!(await d.boardPolicyBound.voidConsumption(c.consumptionId))) continue;
        outcome = { ok: false, detail: 'not applied in time; cancelled' };
        cancelled = true;
      }
      const w = await store.write('apply-outcome', { requestId: c.requestId, consumptionId: c.consumptionId, outcome: outcome.ok ? 'applied' : 'not-applied', detail: (outcome.detail ?? '').slice(0, 500) || undefined, minReader: 2 }, `tj:outcome:${c.requestId}`);
      // Only the cancel branch tells the owner: a saved-but-superseded record may have started cards before the owner's
      // own strict save took it back, and that save already told him in one line (second-pass review, 2026-12-03).
      if (w.ok && cancelled) {
        // Row 9: confirmed counts only; local absence of starts is never reported as fleet-wide.
        void d.notifyOwner?.('Your approval was not applied in time, so it is cancelled. On this machine, no card started from it. Agent cards ask again; I can send you a fresh card.');
      }
    }
  };
  if (d.boardPolicyBound) {
    void recoverBound();
    const t = setInterval(() => { void recoverBound(); }, BOUND_RECOVERY_TICK_MS);
    t.unref?.();
  }

  return runtime;
}
