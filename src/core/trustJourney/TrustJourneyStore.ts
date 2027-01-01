/**
 * The trust journey's authority store (trust-journey spec, Multi-machine posture): one replicated
 * store, `trustJourney`, one kind, `trust-grant-record`. It holds requests, platform receipts,
 * acceptances, consumptions and the durable trust change log. Records are immutable; the index
 * folds them.
 *
 * Persistence is a sink. Where the coherence journal runs, records go through the replicated
 * emitter, so every machine applies the same stream. Where it does not (a single machine with the
 * journal off), a local append-only file is the sink. An emitter answer other than `emitted` is a
 * failed write, never a silent one.
 *
 * The reader rule (spec 6a): a record whose `minReader` is above this build's reader version, or
 * that carries a field this build does not know, is treated as absent for permission and kept as
 * evidence. A record that only restricts is never dropped for being unreadable; the caller treats an
 * unreadable change as "Ask me first".
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { StoreFieldSchema } from '../ReplicatedRecordEnvelope.js';
import type { AcceptanceRecord, AdapterKind, Receipt, RequestRecord } from './accountPath.js';

export const TRUST_GRANT_RECORD_KIND = 'trust-grant-record';
export const TRUST_JOURNEY_STORE_KEY = 'trustJourney';
/** The highest `minReader` this build understands. */
/**
 * 2: the `board-policy-bound` kind (docs/specs/bound-board-policy-approval.md row 7). Its request, consumption and
 * outcome carry `minReader: 2`, so an older reader closes the request and can never consume it.
 * 3: reads pr-description-diff requests (the description route; trust-journey section 6a).
 * 4: reads a pr-description-diff request's `predecessor` and `fullDiff` (server-carried split parts and the full-diff
 *    card, docs/specs/pr-description-route.md section 3). A split part's request carries `minReader: 4`, so an older
 *    reader, which would not see the predecessor rule, closes the request and can never approve the part.
 */
export const TRUST_READER_VERSION = 4;

export const TRUST_RECORD_TYPES = [
  // An approved task step's one result (taskStep.ts). An older reader ignores the type; it permits nothing.
  'task-step-done',
  'request', 'request-status', 'receipt', 'acceptance-sent', 'acceptance', 'acceptance-withdrawn', 'consumption', 'change', 'legacy-grant', 'action-approval', 'dispatch',
  // Approving from the Instar app (docs/specs/app-trust-approval.md): a device's acceptance, its
  // withdrawal, an accepted device's approval of a new device, and the outcome of an applied raise.
  'device-acceptance', 'device-acceptance-withdrawn', 'device-approval', 'apply-outcome',
  // Delivery metadata only: an older reader's schema rejects this unknown record type and its
  // fold has no matching case. The original request and approval checks remain valid; no grant,
  // acceptance or consumption meaning changes, so this does not raise minReader.
  'request-carrier',
  // Who raised a request (approval-request-delivery amendment, 2026-12-03): a label the calling session
  // supplied, never proof and never a permission input. A separate record type, not a request field,
  // because a reader treats a record with an unknown field as absent; an older reader ignores this type.
  'request-origin',
  'request-conversation',
  // Pull request description edits (docs/specs/pr-description-route.md sections 3, 4 and 6). Each is
  // its own type rather than an existing type with extra fields: an older reader rejects an unknown type
  // through its schema, so it asks again instead of admitting a baseline-bound approval as an ordinary one.
  'pr-description-approval', 'pr-description-resolution', 'pr-description-target', 'pr-description-readback',
  'pr-description-closure', 'pr-description-readiness',
  // One dispatch per baseline (section 3, F1): the single-winner baseline claim, written with the dispatch and fenced
  // by the lease epoch, and the record that releases a claim whose earlier edit was not seen to land.
  'pr-description-baseline', 'pr-description-baseline-release',
  // A raw description edit the shell guard allowed while the route was not ready, or could not place
  // (description route spec, section 5/6, F6): a signal only, never a permission input. Its own type, for the same reason.
  'pr-description-raw-edit',
  // The daily end-to-end canary on the test agent (section 6, F4/F5): one run's outcome per record, derived by the
  // server from its own journal (card, approval, dispatch, readback), never from what a session reports. Readiness
  // is per repository and reads the latest of these. Its own type, for the same reason as the others.
  'pr-description-canary',
  // The serving agent's copy of the test agent's latest canary result (section 6, "How the serving agent reads the canary"): pulled over loopback
  // HTTP from the configured fixture source, with that source and the pull time. A health signal for readiness only,
  // never an approval or permission input. Its own type, so an older reader rejects it rather than reading it as a run.
  'pr-description-canary-pull',
  // The calling session's closure capability (section 4), minted when the card is proposed and returned only in the
  // HTTP answer to that session's own request: the record keeps the sha256 alone, keyed by the request.
  'pr-description-caller-capability',
  // A readback deferred to the provider's Retry-After (section 4, "Readback settle"): one scheduled later read, durable,
  // so a restart keeps the date. No write follows from it.
  'pr-description-readback-pending',
  // The canary breaker's probe passes and half-open window per repository (section 6), durable instead of in memory.
  'pr-description-canary-probe',
  // A server-carried split (section 3): the remaining parts' bodies, proposed one by one, each after the previous
  // part read back as `match`, each still approved by the owner.
  'pr-description-split',
  // A suspicion readback (section 5): an opaque raw edit with no dispatch or target record gets its pull request read
  // back against the last known body, and the outcome recorded. A signal only.
  'pr-description-suspicion-readback',
  // A Chief of Staff closure capability the server re-issued after a restart lost the first (section 4, Close the Loop):
  // its sha256 only. Only for a result with no caller capability (a server-proposed split part).
  'pr-description-chief-reissue',
  // A description edit refused because an earlier dispatch held its baseline (section 3, No Manual Work): the server
  // keeps the request and proposes its card itself once the baseline settles. `state` is `waiting`, `retry` (round 7), `proposed` or `gave-up`.
  'pr-description-waiting',
  // Round 9, Accepted Intake Must Drain (through dispatch): the server re-invoked the asking session to make an approved
  // kept or split edit (the write is the connector's, so the server cannot make it itself). One record per attempt,
  // bounded; `outcome` is `sent`, `not-delivered` or `unreached` (raised to the Chief once). Never a permission input.
  'pr-description-reinvoke'] as const;
export type TrustRecordType = typeof TRUST_RECORD_TYPES[number];

/** A change the person can approve, as structured data the server renders and hashes. */
export type TrustChange =
  | { kind: 'trust-grant'; service: string; operation: 'read' | 'write' | 'modify' | 'delete'; level: string }
  | { kind: 'autonomy-profile'; from: string; to: string }
  | { kind: 'config-patch'; patch: Record<string, unknown>; /** Hash of the settings it was written against (the expected revision). */ basedOn?: string }
  | { kind: 'slack-role'; slackUserId: string; displayName: string; role: string; mode: 'register' | 'approve' }
  | { kind: 'board-policy'; policy: string }
  /**
   * The owner's approval of an exact cohort of waiting agent-only cards (bound-board-policy-approval row 1). Built by
   * the server only; everything here is inside `proposalHash`, which the Face ID proof signs.
   */
  | { kind: 'board-policy-bound'; basePolicyRecordId: string; cohort: string[]; cohortDigest: string; pausedIds: string[]; count: number; cardText: string; cardTextSha: string }
  | { kind: 'trust-recovery'; incidentId: string }
  /** One exact action, once (spec section 2, the ask): bound to its action identity. */
  | { kind: 'one-action'; actionIdentity: string; toolName: string; effectKind: string; input: string }
  /**
   * One pull request description replacement, once (description route spec, section 3), shown as the diff against the live
   * description whose exact-bytes hash is `oldBodySha`. The action identity covers the whole new body;
   * `newBodySha` is its exact-bytes hash. `entries` and `title` are exactly as shown (escaped), so the
   * full bodies are never stored.
   */
  | { kind: 'pr-description-diff'; actionIdentity: string; toolName: string; effectKind: string; repository: string; prNumber: number; title: string; oldBodySha: string; newBodySha: string; entries: string[];
    /**
     * Section 3, baseline release: the earlier dispatches on this same baseline that were not seen to land (readback
     * `previous-text`, `mismatch` or `unknown`). Present only on a replacement card, which shows BASELINE_REPLACES_NOTICE;
     * approving it releases those claims. Bound into the proof subject when present.
     */
    replaces?: string[];
    /**
     * A server-carried split part (section 3): the split, this part's 0-based index and the previous part's approvalId.
     * The part cannot be approved until the predecessor's readback is `match`. Bound into the proof subject.
     */
    split?: { splitId: string; part: number; of: number; predecessor?: string };
    /**
     * A full-diff card (section 3): an indivisible edit too large for a card. The card carries a summary and a link to
     * a private view of the complete diff; the approval binds `newBodySha` (the sha256 of the whole new body) and `viewSha`
     * (the sha256 of the diff text the view shows). Bound into the proof subject.
     */
    fullDiff?: { viewId: string; viewSha: string; totalEntries: number } };

/** A description card's approval, bound to the description it was shown against (the description route spec). */
export interface PrDescriptionApprovalRecord {
  approvalId: string;
  actionIdentity: string;
  consumptionId: string;
  expiresAt: string;
  oldBodySha: string;
  newBodySha: string;
  at: string;
}

/**
 * The single resolution of a description approval: `dispatch` (the edit was let through) or `void`
 * (`baseline-changed` or `baseline-taken`). One key per approval, so a dispatch and a void can never both win.
 * `caller` is the calling session, a delivery hint for the readback only, with no authority.
 */
export interface PrDescriptionResolutionRecord {
  approvalId: string;
  outcome: 'dispatch' | 'void';
  reason?: 'baseline-changed' | 'baseline-taken';
  actionIdentity: string;
  repository: string;
  prNumber: number;
  oldBodySha: string;
  newBodySha: string;
  caller?: string;
  /** The lease epoch the dispatch was written under (section 3, F1): required on a dispatch, refused by the store when stale. */
  leaseEpoch?: number;
  at: string;
}

/**
 * The single-winner baseline claim (section 3, One dispatch per baseline), record type `pr-description-baseline`, written
 * under `tj:pr-description-baseline:<owner~name>#<prNumber>:<oldBodySha>:<n>` (n from 0, one more after each release)
 * immediately before the dispatch resolution, under the same lease epoch.
 */
export interface PrDescriptionBaselineClaimRecord {
  approvalId: string;
  repository: string;
  prNumber: number;
  oldBodySha: string;
  leaseEpoch: number;
  /** Round 8: the claiming server process's boot nonce, so a release can prove the claimant process is gone. */
  claimant?: string;
  at: string;
}

/**
 * Releases the claim of an earlier dispatch whose readback was `previous-text`, `mismatch` or `unknown` (section 3): written
 * when the owner approves a replacement card that says so. A closure as `superseded-by-person` or `no-longer-wanted`,
 * through either capability (the caller's, returned in its own proposal answer, or the Chief of Staff's private one), releases the claim too, read straight from
 * its closure record whatever its `closedVia`.
 */
export interface PrDescriptionBaselineReleaseRecord {
  /** The earlier dispatch whose claim this releases. */
  approvalId: string;
  repository: string;
  prNumber: number;
  oldBodySha: string;
  /**
   * `claimant-gone` (round 8): a claim with no dispatch resolution, released by the recovery index only on proof that its
   * claimant can no longer dispatch (`proof`); the release also fences the claimant, whose dispatch the store then refuses.
   * `claim-timeout` is the round 7 reason, still read from older journals.
   */
  reason: 'owner-replacement' | 'claimant-gone' | 'claim-timeout';
  /** `claimant-gone` only: `epoch-moved` (the lease epoch it claimed under has ended), `process-restarted` (the claiming
   *  server process is gone) or `admission-ended` (the claiming call returned without a resolution). */
  proof?: 'epoch-moved' | 'process-restarted' | 'admission-ended';
  /** The replacement card's approval (its receipt ref), or `recovery-index`. */
  releasedBy: string;
  at: string;
}

/** Whether a baseline is held by another dispatch (section 3). */
export interface BaselineHold {
  held: boolean;
  /** The unreleased earlier dispatches holding it. */
  holders: string[];
  /**
   * True when every holder has a terminal readback that is not `match` (`previous-text`, `mismatch` or `unknown`):
   * only a caller closure or an owner-approved replacement card can release it. False while any holder is unsettled.
   */
  settled: boolean;
}

/**
 * The baseline claim key: one baseline admits one dispatch at a time. Pure. `generation` n starts at 0 and increments on
 * each release: a new claim is written only once every earlier claim on the baseline stopped holding, so n is the number
 * of earlier claims on it, readable or not (`baselineClaimCount`). Racing writers compute the same n, so only one wins.
 */
/**
 * Round 12: a repository as one record-key segment. The replicated journal refuses a path-shaped record key (any `/`,
 * CoherenceJournal via validateReplicatedEnvelope), so `owner/name` is written `owner~name` (lowercased; `~` cannot occur
 * in a GitHub owner or name). With a `/` the claim, and so every description dispatch, failed on any journal-backed store.
 */
export function repoKeySegment(repository: string): string {
  return repository.toLowerCase().replace(/\//g, '~');
}

export function baselineClaimKey(repository: string, prNumber: number, oldBodySha: string, generation: number): string {
  return `tj:pr-description-baseline:${repoKeySegment(repository)}#${prNumber}:${oldBodySha}:${generation}`;
}

/** A small one-action description edit's readback target, written before its ordinary dispatch. */
export interface PrDescriptionTargetRecord {
  approvalId: string;
  actionIdentity: string;
  repository: string;
  prNumber: number;
  newBodySha: string;
  caller?: string;
  at: string;
}

/** What a readback found (section 4). `not-matched` is a small edit's non-match, handled like `mismatch`. */
export type PrDescriptionReadbackResult = 'match' | 'previous-text' | 'mismatch' | 'not-matched' | 'unknown';

export interface PrDescriptionReadbackRecord {
  approvalId: string;
  prNumber: number;
  repository: string;
  result: PrDescriptionReadbackResult;
  observedSha?: string;
  /**
   * sha256 (hex) of the two closure capabilities minted with a non-match result (section 4): one delivered
   * privately to the calling session, one privately to the Chief of Staff's session (never in a topic). Never the capabilities themselves. Absent on
   * `match`, so a matched result can never be closed.
   */
  callerCapabilitySha?: string;
  chiefCapabilitySha?: string;
  at: string;
}

/**
 * A closure of an open readback result: a signal, never an erasure (it is still listed to the Chief). It names
 * the delivery whose capability closed it, never the capability or a session name (a name is never authority).
 */
export interface PrDescriptionClosureRecord {
  approvalId: string;
  reason: 'superseded-by-person' | 'no-longer-wanted' | 'made-again';
  /**
   * `linked-replacement`: closed by the server because a replacement card for the same baseline (same oldBodySha, naming
   * this approvalId in `replaces`) read back as `match`. `replacedBy` names that replacement's approvalId.
   */
  closedVia: 'caller-session' | 'chief-item' | 'chief-reissued' | 'linked-replacement';
  replacedBy?: string;
  at: string;
}

/** A suspicion readback of an opaque raw edit (section 5). `baselineSha` is the last known body before it, when known. */
export interface PrDescriptionSuspicionReadbackRecord {
  rawEditId: string;
  repository: string;
  prNumber: number;
  result: 'unchanged' | 'changed' | 'no-baseline' | 'unreadable';
  baselineSha?: string;
  observedSha?: string;
  at: string;
}

/** A re-issued Chief of Staff closure capability for one result (section 4): its sha256 only, never the value. */
export interface PrDescriptionChiefReissueRecord {
  approvalId: string;
  chiefCapabilitySha: string;
  /** Round 9: written as a second record once the capability reached the Chief (`delivered`). */
  outcome?: 'delivered';
  at: string;
}

/**
 * A request waiting on a held baseline (section 3), and what became of it. `waiting` keeps the request (with its body, or,
 * when the body would not fit one journal entry, only `bodySha` and `bodyHeld: 'memory'`); `retry` records one failed
 * attempt to propose it and when the next is due (round 7, its own bounded drain); `proposed` and `gave-up` are terminal.
 */
export interface PrDescriptionWaitingRecord {
  waitId: string;
  state: 'waiting' | 'retry' | 'proposed' | 'gave-up';
  toolName: string;
  repository: string;
  prNumber: number;
  /** The held baseline it waits on. */
  oldBodySha: string;
  /** The complete new description (only on `waiting`, when it fits the journal entry). */
  body?: string;
  /** sha256 of the new description, always on `waiting` (round 7). */
  bodySha?: string;
  /** A kept split (round 7): its complete parts, in order, instead of `body`. */
  parts?: string[];
  /** Legacy (round 7 only): `memory` marked a body held in one machine's memory. Round 8 never writes it; a record that
   *  still carries it has no body to dispatch and is closed `too-large` by the drain after one look. */
  bodyHeld?: 'memory';
  /** `retry`: the attempt number (1-based) and when the next attempt is due. */
  attempt?: number;
  nextAt?: string;
  /** Terminal states: what happened (`sent`, `no-change`, `already-proposed`, `reads-exhausted`, `lost-on-restart`, ...). */
  outcome?: string;
  raisedBy?: string;
  at: string;
}

/** The calling session's closure capability for a card request (section 4): its sha256 only, never the value. */
export interface PrDescriptionCallerCapabilityRecord {
  requestId: string;
  callerCapabilitySha: string;
  at: string;
}

/** One scheduled later read of a readback, at the provider's Retry-After (section 4). */
export interface PrDescriptionReadbackPendingRecord {
  approvalId: string;
  readAt: string;
  at: string;
}

/** A canary breaker probe pass, or a half-open window, for one repository (section 6). */
export interface PrDescriptionCanaryProbeRecord {
  repository: string;
  /** `write-corroborated` (round 8): while the write breaker was open, a probe re-verified the connector's write permission
   *  (the connector's own check) and the read; it admits exactly one write trial (canaryRunDecision). */
  state: 'probe-pass' | 'half-open' | 'write-corroborated';
  /** On `half-open`: the window's end. */
  halfOpenUntil?: string;
  at: string;
}

/** A server-carried split (section 3). `parts` are the full new bodies in order; part 0 is proposed at once. */
export interface PrDescriptionSplitRecord {
  splitId: string;
  toolName: string;
  repository: string;
  prNumber: number;
  oldBodySha: string;
  parts: string[];
  /** Round 9: the asking session, a delivery hint for the re-invocation only (no authority). */
  raisedBy?: string;
  at: string;
}

/** Round 9: one re-invocation of the asking session for an approved kept or split edit. */
export interface PrDescriptionReinvokeRecord {
  approvalId: string;
  attempt: number;
  nextAt: string;
  outcome: 'sent' | 'not-delivered' | 'unreached';
  repository: string;
  prNumber: number;
  raisedBy?: string;
  at: string;
}

/** One protected repository's readiness (section 6, F4): one repository's result never stands in for another's. */
export interface PrDescriptionRepositoryReadiness {
  repository: string;
  ready: boolean;
  /** Why this repository is not ready, the agent-wide reasons included (empty when ready). */
  reasons: string[];
  /**
   * Round 8, A Safeguard Must Leave a Benefit: true when no governed route can complete on this repository (the read
   * credential, the connector's write, the approval path or the card is missing, the connector's writes keep failing, or
   * readiness was never proven because no canary source is configured). The guard then observes (records, reads back)
   * instead of refusing. Absent on a transient lapse, which keeps the ruled refusal.
   */
  observe?: boolean;
}

/** The holder's readiness for the shell guard (section 6). */
export interface PrDescriptionReadinessRecord {
  /** True only when every protected repository is ready. */
  ready: boolean;
  holder: string;
  /** Why it is not ready (empty when ready): the union of every repository's reasons. */
  reasons: string[];
  /** The result per protected repository. The guard answers from the entry for its repository only. */
  repositories: PrDescriptionRepositoryReadiness[];
  at: string;
}

/** Why a raw description edit was allowed and recorded (the shell guard's allow-recorded kinds). */
// `unverified-raw-edit`: an edit whose words cannot prove what it changes. During a readiness lapse the guard refuses (the
// spec's lapse rule: refuse, name the lapse, raise a degradation alert), so a lapse never produces one.
// `title-only-allowed`: an edit the guard could see changes no body (a title-only edit) and so allowed; it is recorded so the
// allow path leaves evidence too (section 5).
export type PrDescriptionRawEditKind = 'unverified-raw-edit' | 'title-only-allowed' | 'observe-mode-allowed';
export const PR_DESCRIPTION_RAW_EDIT_KINDS: readonly PrDescriptionRawEditKind[] = ['unverified-raw-edit', 'title-only-allowed', 'observe-mode-allowed'];

/**
 * A raw description edit the shell guard allowed and reported (section 5/6, F6). Only the command's sha256 is
 * kept, never its text. `repository` may be 'unknown' when the guard could not tell which one it touched.
 * `machine` is where the edit was reported. A signal for the Chief of Staff, never an authority input.
 */
export interface PrDescriptionRawEditRecord {
  kind: PrDescriptionRawEditKind;
  repository: string;
  prNumber?: number;
  commandSha256: string;
  machine: string;
  at: string;
}
/** The steps of one end-to-end canary run, in order (section 6). `probe` is the breaker's read-only probe. */
// `write-access` is the pre-dispatch check that the server's credential can write the canary pull request's repository
// (section 6): a run that fails it records `failedStep: 'write-access'`, so a missing write permission never reads as a
// readback failure.
export type PrDescriptionCanaryStep = 'card' | 'approve' | 'dispatch' | 'readback' | 'probe' | 'write-access';
export const PR_DESCRIPTION_CANARY_STEPS: readonly PrDescriptionCanaryStep[] = ['card', 'approve', 'dispatch', 'readback', 'probe', 'write-access'];

/**
 * One canary run's outcome (section 6, F4/F5). `steps` are the steps the server's own records show completed, in order;
 * `result` is `match` only when all four full-run steps completed and the readback recorded `match`. `failedStep`
 * names the first step that did not complete (`probe` for a failed breaker probe). Written on the lease holder only.
 */
export interface PrDescriptionCanaryRecord {
  runId: string;
  repository: string;
  prNumber: number;
  result: 'match' | 'failed';
  steps: PrDescriptionCanaryStep[];
  failedStep?: PrDescriptionCanaryStep;
  approvalId?: string;
  at: string;
}
/**
 * The serving agent's copy of one test-agent canary run (section 6, "How the serving agent reads the canary"). The run fields are the test
 * agent's own record as served by its read-only canary-status route; `runAt` is that run's time (staleness is judged
 * on it), `source` names where it was pulled from (`127.0.0.1:<port>`, never a token), and `at` is the pull time.
 */
export interface PrDescriptionCanaryPullRecord {
  repository: string;
  prNumber: number;
  runId: string;
  result: 'match' | 'failed';
  steps: PrDescriptionCanaryStep[];
  failedStep?: PrDescriptionCanaryStep;
  runAt: string;
  source: string;
  /** The machine whose server pulled it over its own loopback (K). Absent on records written before this field. */
  machine?: string;
  at: string;
}
/** How many canary records the fold keeps per repository (the journal keeps them all). */
export const CANARY_RECORDS_KEPT = 60;

/** How many raw-edit records the fold keeps in memory (the journal keeps them all). */
export const RAW_EDITS_KEPT = 500;

/** A description edit the readback reads: a dispatch resolution, or a small edit's target once its ordinary dispatch is durable. */
export interface PrDescriptionReadable {
  approvalId: string;
  repository: string;
  prNumber: number;
  oldBodySha: string | null;
  newBodySha: string;
  caller?: string;
  at: string;
}

export interface ChangeLogRecord {
  changeId: string;
  /** What changed: for a trust level, `${service}.${operation}`. */
  key: string;
  from: string | null;
  to: string;
  direction: 'raise' | 'lower' | 'same';
  /** The consumption that proved a raise; absent for a narrowing. */
  consumptionId?: string;
  source: string;
  at: string;
  minReader: number;
}

export interface ConsumptionRecord {
  consumptionId: string;
  requestId: string;
  receiptId: string;
  acceptanceId: string;
  proposalHash: string;
  principal: string;
  at: string;
  /** Present on a device approval: `accepted-device`, with the approving device. Absent on the chat path. */
  kind?: 'accepted-device';
  deviceId?: string;
  /** `board-policy-bound` only: the machine that wrote it (only it recovers it) and the recovery deadline (row 9). */
  machine?: string;
  recoverBy?: string;
}

/**
 * A paired device's recorded acceptance (app-trust-approval §A): its approvals count for `principal`
 * while it is current. It belongs to one key: the device key fingerprint and the presence key's hash.
 */
export interface DeviceAcceptanceRecord {
  acceptanceId: string;
  principal: string;
  deviceId: string;
  /** The device key's fingerprint (`deviceFingerprint`, the one shown at pairing). */
  keyFingerprint: string;
  /** SHA-256 hex of the presence key the device approves with. */
  presenceKeyHash: string;
  /** The presence key's access policy, as the app reports it. */
  keyPolicy: 'biometryCurrentSet' | 'userPresence';
  /** SHA-256 hex of the disclosure text the app showed. */
  disclosureHash: string;
  /**
   * How it was allowed: the first local pairing, a phone the approver-mark migration kept (first acceptance only),
   * another accepted device's approval, or the local key replacement.
   */
  via: 'local-install' | 'kept-approver' | 'accept-device' | 'local-override';
  /** For `accept-device`: the approval it used (single use). */
  approvalId?: string;
  acceptedAt: string;
  withdrawnAt?: string;
}

/** An accepted device's approval of a new device's acceptance (single use, short-lived). */
export interface DeviceApprovalRecord {
  approvalId: string;
  approverDeviceId: string;
  approverAcceptanceId: string;
  deviceId: string;
  keyFingerprint: string;
  disclosureHash: string;
  expiresAt: string;
  at: string;
}

/** A device delivery marker, bound to an existing immutable request rather than replacing it. */
interface RequestCarrierRecord {
  requestId: string;
  principal: string;
  proposalHash: string;
  expiresAt: string;
  adapter: 'device';
}

/** What happened after a consumption: written once the apply returns. A consumption without one is `unknown`. */
export interface ApplyOutcomeRecord {
  requestId: string;
  consumptionId: string;
  outcome: 'applied' | 'not-applied';
  detail?: string;
  at: string;
}

const KNOWN = new Set([
  'recordType', 'recordKey', 'hlc', 'op', 'origin', 'observed', 'at', 'minReader',
  // request
  'requestId', 'code', 'proposalHash', 'principal', 'adapter', 'approverPlatformId', 'cardMessageId', 'cardChatId', 'cardTopicId',
  'expiresAt', 'status', 'change', 'summary',
  // a card with buttons (requestCard.ts). A reader that does not know these fields closes the request, so it never
  // answers a card it cannot read; `declinedBy` on a request-status reads there as closed too.
  'cardButtons', 'noticeTopicId', 'noticeMessageId', 'cardConversation', 'cardReason', 'cardTitle', 'cardAct', 'cardHash', 'declinedBy', 'againOf',
  // request-origin and request-conversation
  'raisedBy',
  // receipt
  'receiptId', 'senderId', 'chatId', 'chatType', 'messageId', 'replyToMessageId', 'text', 'senderIsBot', 'forwarded',
  'uniqueKey', 'receivedAt', 'receivedBy',
  // an Approve tap's topic (its `kind` is shared below)
  'topicId',
  // a receipt no person typed (the canary's scripted fixture approval, decision 16)
  'scriptedBy',
  // acceptance
  'acceptanceId', 'accountId', 'acceptedAt', 'withdrawnAt', 'statementMessageId',
  // consumption / change
  'consumptionId', 'changeId', 'key', 'from', 'to', 'direction', 'source',
  // legacy grants, one-action approvals, dispatches
  'machine', 'behaviour', 'actionIdentity', 'approvalId', 'afterChange',
  // device acceptances, device approvals, apply outcomes (app-trust-approval)
  'deviceId', 'keyFingerprint', 'presenceKeyHash', 'keyPolicy', 'disclosureHash', 'via', 'approverDeviceId',
  'approverAcceptanceId', 'reason', 'outcome', 'detail', 'kind',
  // bound board-policy approval (minReader 2)
  'recoverBy',
  // pull request description records (the description route spec): every field of every new type
  'oldBodySha', 'newBodySha', 'repository', 'prNumber', 'caller', 'result', 'observedSha', 'callerCapabilitySha', 'chiefCapabilitySha', 'closedVia', 'ready', 'holder', 'reasons',
  // pr-description-raw-edit (its kind, repository, prNumber and machine reuse the fields above)
  'commandSha256',
  // dispatch fence and baseline claims/releases (section 3, F1)
  'leaseEpoch', 'releasedBy', 'claimant', 'proof',
  // per-repository readiness results (section 6, F4)
  'repositories',
  // pr-description-canary (its repository, prNumber, result and approvalId reuse the fields above)
  'runId', 'steps', 'failedStep',
  // pr-description-canary-pull (its run fields reuse the above; `source` is shared with consumption records)
  'runAt',
  // closure by a linked replacement; readback pending; canary probe state; split records
  'replacedBy', 'readAt', 'state', 'halfOpenUntil', 'splitId', 'toolName', 'parts',
  // suspicion readbacks, re-issued Chief capabilities, waiting requests (round 6)
  'rawEditId', 'baselineSha', 'waitId', 'body', 'bodySha', 'bodyHeld', 'attempt', 'nextAt', 'split',
]);

const str = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** A raw-edit record the fold keeps: a known kind, a repository, a sha256 and a machine; prNumber optional. Pure. */
export function foldableRawEdit(e: Partial<PrDescriptionRawEditRecord>): e is PrDescriptionRawEditRecord {
  return (PR_DESCRIPTION_RAW_EDIT_KINDS as readonly unknown[]).includes(e.kind) && str(e.repository, 200)
    && typeof e.commandSha256 === 'string' && /^[0-9a-f]{64}$/.test(e.commandSha256) && str(e.machine, 200) && str(e.at, 40)
    && (e.prNumber === undefined || (Number.isSafeInteger(e.prNumber) && e.prNumber > 0));
}

/** A canary record the fold keeps. Pure. */
export function foldableCanary(c: Partial<PrDescriptionCanaryRecord>): c is PrDescriptionCanaryRecord {
  return str(c.runId, 100) && str(c.repository, 200) && typeof c.prNumber === 'number' && Number.isSafeInteger(c.prNumber) && c.prNumber > 0
    && (c.result === 'match' || c.result === 'failed') && Array.isArray(c.steps)
    && c.steps.every((x) => (PR_DESCRIPTION_CANARY_STEPS as readonly unknown[]).includes(x))
    && (c.failedStep === undefined || (PR_DESCRIPTION_CANARY_STEPS as readonly unknown[]).includes(c.failedStep))
    && (c.result !== 'match' || (['card', 'approve', 'dispatch', 'readback'] as const).every((x) => c.steps!.includes(x)))
    && str(c.at, 40);
}

/** A pulled canary record the fold keeps. Pure. */
export function foldableCanaryPull(c: Partial<PrDescriptionCanaryPullRecord>): c is PrDescriptionCanaryPullRecord {
  return typeof c.source === 'string' && /^(127\.0\.0\.1|\[::1\]):[0-9]{1,5}$/.test(c.source) && str(c.runAt, 40) && str(c.at, 40) && (c.machine === undefined || str(c.machine, 200))
    && foldableCanary({ runId: c.runId, repository: c.repository, prNumber: c.prNumber, result: c.result, steps: c.steps, failedStep: c.failedStep, at: c.runAt });
}

const SCHEMA_KNOWN = new Set([...KNOWN, 'originConversation']);

/** Envelope-store schema: shape checks only; the index applies the reader rule. */
export const trustGrantRecordStoreSchema: StoreFieldSchema = {
  knownFields: [...SCHEMA_KNOWN].filter((k) => !['recordKey', 'hlc', 'op', 'origin', 'observed'].includes(k)),
  validate(raw) {
    if (raw.op === 'delete') return null; // immutable
    const t = raw.recordType;
    if (typeof t !== 'string' || !(TRUST_RECORD_TYPES as readonly string[]).includes(t)) return null;
    if (!str(raw.at, 40)) return null;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) if (!['recordKey', 'hlc', 'op', 'origin', 'observed'].includes(k)) out[k] = v;
    return out;
  },
};

export const TRUST_GRANT_KIND_REGISTRATION = { kind: TRUST_GRANT_RECORD_KIND, store: TRUST_JOURNEY_STORE_KEY, schema: trustGrantRecordStoreSchema } as const;

export type TrustRecord = Record<string, unknown> & { recordType: TrustRecordType; at: string };

/** Write conversation ownership as its own forward-compatible companion record. */
export async function recordConversation(store: TrustJourneyStore, requestId: string, originConversation: string | undefined, log?: (event: string, detail: Record<string, unknown>) => void): Promise<void> {
  if (!originConversation || store.requestConversation(requestId)) return;
  try {
    const w = await store.write('request-conversation', { requestId, originConversation }, `tj:request-conversation:${requestId}`);
    if (!w.ok) log?.('trust-request-conversation-not-recorded', { requestId });
  } catch (err) {
    // @silent-fallback-ok — the request remains live but cannot be withdrawn by conversation.
    log?.('trust-request-conversation-not-recorded', { requestId, error: err instanceof Error ? err.message : String(err) });
  }
}

/** Where records are written. `append` resolves to true only when the record is durable. */
export interface TrustRecordSink {
  append(recordKey: string, rec: TrustRecord): Promise<boolean>;
  loadAll(): TrustRecord[];
  readonly description: string;
}

/** Local append-only file, fsynced per write. Used where the coherence journal is off. */
export class LocalFileTrustSink implements TrustRecordSink {
  readonly description: string;
  constructor(private readonly file: string) { this.description = `local file ${path.basename(file)}`; }
  async append(recordKey: string, rec: TrustRecord): Promise<boolean> {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const fd = fs.openSync(this.file, 'a', 0o600);
      try { fs.writeSync(fd, JSON.stringify({ ...rec, recordKey }) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      return true;
    } catch { // @silent-fallback-ok: the caller treats false as a failed write and refuses the action
      return false;
    }
  }
  loadAll(): TrustRecord[] {
    let text = '';
    try { text = fs.readFileSync(this.file, 'utf8'); } catch { return []; } // @silent-fallback-ok: no file yet is an empty store
    const out: TrustRecord[] = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try { const r = JSON.parse(line); if (r && typeof r === 'object' && typeof r.recordType === 'string') out.push(r); } catch { /* @silent-fallback-ok: torn trailing line after a crash */ }
    }
    return out;
  }
}

/** The index: every fold is over immutable records, rebuilt at boot and updated on each commit. */
export class TrustJourneyStore {
  private records = new Map<string, TrustRecord>();
  private requests = new Map<string, RequestRecord & { change: TrustChange; summary: string[] }>();
  // Keep raw base/card records above for chat receipt verification. Markers may arrive first,
  // but are never requests themselves. Keep each marker so a mismatched one cannot shadow a
  // matching one merely because replication presented it later.
  private requestCarriers = new Map<string, RequestCarrierRecord[]>();
  private requestOrigins = new Map<string, { raisedBy: string; at: string }>();
  private requestConversations = new Map<string, { originConversation: string; at: string }>();
  private receiptsByKey = new Map<string, Receipt>();
  private consumedReceiptKeys = new Set<string>();
  /** Used state from consumption records, independent of load order (a consumption may fold first). */
  private consumedReceiptIds = new Set<string>();
  private consumedRequestIds = new Set<string>();
  /** Terminal request states from request-status records, also order-independent. */
  private closedRequests = new Map<string, RequestRecord['status']>();
  private declinedAt = new Map<string, string>();
  private withdrawnAcceptanceIds = new Set<string>();
  private acceptances = new Map<string, AcceptanceRecord>();
  private acceptanceSent = new Map<string, { statementMessageId: string; at: string; accountId?: string; declined?: boolean }>();
  private consumptions = new Map<string, ConsumptionRecord>();
  private changes: ChangeLogRecord[] = [];
  /** Legacy grants by kind key: the machines whose gate config defines today's behaviour. */
  private legacy = new Map<string, Array<{ machine: string; behaviour: string; at: string; afterChange: string | null }>>();
  private deviceAcceptances = new Map<string, DeviceAcceptanceRecord>();
  private deviceApprovals = new Map<string, DeviceApprovalRecord>();
  /** Device approvals already used by an acceptance (order-independent). */
  private usedDeviceApprovals = new Set<string>();
  private outcomes = new Map<string, ApplyOutcomeRecord>();
  private consumptionByRequest = new Map<string, ConsumptionRecord>();
  private taskStepUses = new Map<string, { machine: string; conversation: string; at: string }>();
  private taskStepResults = new Map<string, { approvalId: string; outputDigest: string; machine: string }>();
  private actionApprovals = new Map<string, Array<{ approvalId: string; consumptionId: string; expiresAt?: string }>>();
  private dispatchedApprovals = new Set<string>();
  /** Description approvals by action identity (the description route spec). */
  private descriptionApprovals = new Map<string, PrDescriptionApprovalRecord[]>();
  /** Description approvals with a resolution (either outcome): one used set, order-independent. */
  private usedDescriptionApprovals = new Set<string>();
  /** Round 14: closed kept requests dropped from the in-memory index (the journal keeps every record). */
  private keptPruned = new Set<string>();
  private resolutions = new Map<string, PrDescriptionResolutionRecord>();
  private targets = new Map<string, PrDescriptionTargetRecord>();
  /** Readbacks and closures by approval id: the first recorded wins. */
  private readbacks = new Map<string, PrDescriptionReadbackRecord>();
  private closures = new Map<string, PrDescriptionClosureRecord>();
  private readiness: PrDescriptionReadinessRecord | null = null;
  /** Baseline claims by `repository#prNumber:oldBodySha` (lowercased repository), readable or not: a claim only restricts. */
  private baselineClaims = new Map<string, PrDescriptionBaselineClaimRecord[]>();
  /** Owner-approved releases by the released dispatch's approval id. */
  private baselineReleases = new Map<string, PrDescriptionBaselineReleaseRecord[]>();
  /** Canary records by lowercased repository, oldest first, at most CANARY_RECORDS_KEPT each. */
  private canaries = new Map<string, PrDescriptionCanaryRecord[]>();
  /** Pulled test-agent canary records by lowercased repository, oldest pull first, at most CANARY_RECORDS_KEPT each. */
  private canaryPulls = new Map<string, PrDescriptionCanaryPullRecord[]>();
  /** Caller capability shas by request id (first wins). */
  private callerCapabilities = new Map<string, string>();
  /** Scheduled later reads by approval id (the latest wins). */
  private readbackPendings = new Map<string, PrDescriptionReadbackPendingRecord>();
  private suspicionReadbacks = new Map<string, PrDescriptionSuspicionReadbackRecord>();
  private chiefReissues = new Map<string, string[]>();
  private chiefReissueHistories = new Map<string, Array<{ at: string; delivered: boolean }>>();
  private waiting = new Map<string, PrDescriptionWaitingRecord>();
  private waitingProposed = new Set<string>();
  private waitingClosed = new Map<string, PrDescriptionWaitingRecord>();
  private waitingRetries = new Map<string, PrDescriptionWaitingRecord>();
  /** How many deferred reads past the give-up mark each readback has scheduled (one record per read, each its own key). */
  private readbackPendingCounts = new Map<string, number>();
  /** Canary probe state by lowercased repository, oldest first. */
  private canaryProbes = new Map<string, PrDescriptionCanaryProbeRecord[]>();
  /** Splits by id (first wins). */
  private splits = new Map<string, PrDescriptionSplitRecord>();
  private reinvokeRecords = new Map<string, PrDescriptionReinvokeRecord[]>();
  /** The most recent raw description edits reported by the guard, oldest first, at most RAW_EDITS_KEPT. */
  private rawEditList: PrDescriptionRawEditRecord[] = [];
  /** Keys being written right now (reserved before the durable wait). */
  private pendingKeys = new Set<string>();
  /** Records kept as evidence but not used for permission (reader rule). */
  unreadable = 0;
  /** Keys whose change history holds a record this build cannot read: treated as "Ask me first". */
  private unreadableKeys = new Set<string>();

  /**
   * `readerVersion` is this build's TRUST_READER_VERSION; a test passes an older one to read the journal as an
   * earlier build would (the reader rule is the same code in every build).
   */
  /**
   * `leaseEpoch` is the current serving-lease epoch (section 3, F1). A dispatch resolution or baseline claim is written only
   * when it carries exactly this epoch; with no source, none is written (fail closed).
   */
  constructor(private readonly sink: TrustRecordSink, private readonly now: () => Date = () => new Date(), private readonly readerVersion: number = TRUST_READER_VERSION,
    private readonly leaseEpoch?: () => number | null) {
    for (const r of sink.loadAll()) this.fold(String(r.recordKey ?? ''), r);
  }

  get sinkDescription(): string { return this.sink.description; }

  /** Applies records committed elsewhere (a peer, or this machine's own journal commit). */
  applyCommitted(records: Array<{ recordKey: string; data: Record<string, unknown> }>): void {
    for (const { recordKey, data } of records) this.fold(recordKey, data as TrustRecord);
  }

  private readable(r: TrustRecord): boolean {
    const mr = typeof r.minReader === 'number' ? r.minReader : 1;
    if (mr > this.readerVersion) return false;
    for (const k of Object.keys(r)) if (!KNOWN.has(k) && !(r.recordType === 'request-conversation' && k === 'originConversation')) return false;
    return true;
  }

  private fold(recordKey: string, r: TrustRecord): void {
    if (!recordKey || this.records.has(recordKey)) return;
    this.records.set(recordKey, r);
    if (!this.readable(r)) {
      this.unreadable++;
      if (r.recordType === 'change' && typeof r.key === 'string') this.unreadableKeys.add(r.key);
      // A record that only restricts is never dropped for being unreadable (spec 6a reader rule):
      // its restricting effect applies, keyed by id.
      if ((r.recordType === 'acceptance-withdrawn' || r.recordType === 'device-acceptance-withdrawn') && typeof r.acceptanceId === 'string') this.withdrawnAcceptanceIds.add(r.acceptanceId);
      // An unreadable acceptance grants nothing, but the approval it used stays used.
      if (r.recordType === 'device-acceptance' && typeof r.approvalId === 'string') this.usedDeviceApprovals.add(r.approvalId);
      if (r.recordType === 'consumption') {
        if (typeof r.receiptId === 'string') this.consumedReceiptIds.add(r.receiptId);
        if (typeof r.requestId === 'string') this.consumedRequestIds.add(r.requestId);
      }
      if (r.recordType === 'request-status' && typeof r.requestId === 'string') this.closedRequests.set(r.requestId, 'superseded');
      if (r.recordType === 'dispatch' && typeof r.approvalId === 'string') this.dispatchedApprovals.add(r.approvalId);
      // Description route: a description resolution this build cannot read still uses its approval up (it only restricts).
      if (r.recordType === 'pr-description-resolution' && typeof r.approvalId === 'string') this.usedDescriptionApprovals.add(r.approvalId);
      // A baseline claim this build cannot read still holds its baseline (it only restricts).
      if (r.recordType === 'pr-description-baseline') this.foldClaim(r);
      if (r.recordType === 'request' && typeof r.requestId === 'string') this.closedRequests.set(r.requestId, 'superseded');
      return;
    }
    switch (r.recordType) {
      case 'request': {
        // The card record (with its message id) wins over the first write, in any load order.
        const prev = this.requests.get(r.requestId as string);
        if (prev && prev.cardMessageId && !r.cardMessageId) break;
        // SEC-141: a request's change and proposal hash are fixed by the first record seen for it. A
        // later record may add the card's message and chat ids, and only when it names the same hash;
        // it can never replace what the request would change.
        if (prev) {
          if (r.proposalHash !== prev.proposalHash) break;
          // A private typed card replaces a topic card (the owner asked for it), never the reverse, in any load order.
          if (prev.cardMessageId && !prev.cardTopicId && r.cardTopicId) break;
          this.requests.set(r.requestId as string, { ...prev, cardMessageId: (r.cardMessageId as string) ?? prev.cardMessageId, cardChatId: (r.cardChatId as string) ?? prev.cardChatId, cardTopicId: r.cardTopicId as string | undefined,
            ...(r.cardButtons === true ? { cardButtons: true } : {}),
            ...(typeof r.noticeMessageId === 'string' && typeof r.noticeTopicId === 'string' ? { noticeMessageId: r.noticeMessageId, noticeTopicId: r.noticeTopicId } : {}) });
          break;
        }
        this.requests.set(r.requestId as string, { ...(r as unknown as RequestRecord), change: r.change as TrustChange, summary: (r.summary as string[]) ?? [] });
        break;
      }
      case 'request-origin': {
        if (!str(r.requestId) || !str(r.raisedBy, 200) || this.requestOrigins.has(r.requestId)) break;
        this.requestOrigins.set(r.requestId, { raisedBy: r.raisedBy, at: r.at });
        break;
      }
      case 'request-conversation': {
        if (!str(r.requestId, 200) || !str(r.originConversation, 200) || this.requestConversations.has(r.requestId)) break;
        this.requestConversations.set(r.requestId, { originConversation: r.originConversation, at: r.at });
        break;
      }
      case 'request-carrier': {
        if (r.adapter !== 'device' || !str(r.requestId) || !str(r.principal)
          || !str(r.proposalHash) || !str(r.expiresAt, 40)) break;
        const carriers = this.requestCarriers.get(r.requestId) ?? [];
        carriers.push({ requestId: r.requestId, principal: r.principal,
          proposalHash: r.proposalHash, expiresAt: r.expiresAt, adapter: 'device' });
        this.requestCarriers.set(r.requestId, carriers);
        break;
      }
      case 'request-status': {
        if (r.status !== 'open') {
          this.closedRequests.set(r.requestId as string, r.declinedBy === 'owner' ? 'declined' : r.status as RequestRecord['status']);
          if (r.declinedBy === 'owner') this.declinedAt.set(r.requestId as string, r.at);
        }
        break;
      }
      case 'receipt': this.receiptsByKey.set(r.uniqueKey as string, r as unknown as Receipt); break;
      case 'acceptance-sent': this.acceptanceSent.set(`${r.principal}|${r.adapter}`, { statementMessageId: r.statementMessageId as string, at: r.at, ...(typeof r.accountId === 'string' ? { accountId: r.accountId } : {}), ...(r.declinedBy === 'owner' ? { declined: true } : {}) }); break;
      case 'acceptance': this.acceptances.set(`${r.principal}|${r.adapter}`, r as unknown as AcceptanceRecord); break;
      case 'acceptance-withdrawn': this.withdrawnAcceptanceIds.add(r.acceptanceId as string); break;
      case 'consumption': {
        const c = r as unknown as ConsumptionRecord;
        this.consumptions.set(c.consumptionId, c);
        this.consumedReceiptIds.add(c.receiptId);
        this.consumedRequestIds.add(c.requestId);
        this.consumptionByRequest.set(c.requestId, c);
        break;
      }
      case 'device-acceptance': {
        const a = r as unknown as DeviceAcceptanceRecord;
        this.deviceAcceptances.set(a.acceptanceId, a);
        if (a.approvalId) this.usedDeviceApprovals.add(a.approvalId);
        break;
      }
      case 'device-acceptance-withdrawn': this.withdrawnAcceptanceIds.add(r.acceptanceId as string); break;
      case 'device-approval': { const a = r as unknown as DeviceApprovalRecord; this.deviceApprovals.set(a.approvalId, a); break; }
      case 'apply-outcome': {
        const o = r as unknown as ApplyOutcomeRecord;
        if (!this.outcomes.has(o.requestId)) this.outcomes.set(o.requestId, o);
        break;
      }
      case 'change': this.changes.push(r as unknown as ChangeLogRecord); break;
      case 'legacy-grant': {
        const list = this.legacy.get(r.key as string) ?? [];
        list.push({ machine: String(r.machine), behaviour: String(r.behaviour), at: r.at, afterChange: typeof r.afterChange === 'string' ? r.afterChange : null });
        this.legacy.set(r.key as string, list);
        break;
      }
      case 'action-approval': {
        const list = this.actionApprovals.get(r.actionIdentity as string) ?? [];
        list.push({ approvalId: String(r.approvalId), consumptionId: String(r.consumptionId), ...(typeof r.expiresAt === 'string' ? { expiresAt: r.expiresAt } : {}) });
        this.actionApprovals.set(r.actionIdentity as string, list);
        break;
      }
      case 'dispatch':
        this.dispatchedApprovals.add(r.approvalId as string);
        if (str(r.machine, 200) && str(r.caller, 200)) this.taskStepUses.set(r.approvalId as string, { machine: r.machine, conversation: r.caller, at: r.at });
        break;
      case 'task-step-done':
        if (str(r.approvalId, 200) && str(r.bodySha, 64) && str(r.machine, 200) && !this.taskStepResults.has(r.approvalId)) this.taskStepResults.set(r.approvalId, { approvalId: r.approvalId, outputDigest: r.bodySha, machine: r.machine });
        break;
      case 'pr-description-approval': {
        const a = r as unknown as PrDescriptionApprovalRecord;
        if (!str(a.approvalId) || !str(a.actionIdentity) || !str(a.oldBodySha, 64) || !str(a.newBodySha, 64) || !str(a.expiresAt, 40)) break;
        const list = this.descriptionApprovals.get(a.actionIdentity) ?? [];
        list.push(a);
        this.descriptionApprovals.set(a.actionIdentity, list);
        break;
      }
      case 'pr-description-resolution': {
        const x = r as unknown as PrDescriptionResolutionRecord;
        if (!str(x.approvalId)) break;
        this.usedDescriptionApprovals.add(x.approvalId);
        if ((x.outcome === 'dispatch' || x.outcome === 'void') && str(x.repository, 200) && typeof x.prNumber === 'number'
          && str(x.oldBodySha, 64) && str(x.newBodySha, 64) && !this.resolutions.has(x.approvalId)) this.resolutions.set(x.approvalId, x);
        break;
      }
      case 'pr-description-target': {
        const t = r as unknown as PrDescriptionTargetRecord;
        if (str(t.approvalId) && str(t.repository, 200) && typeof t.prNumber === 'number' && str(t.newBodySha, 64) && !this.targets.has(t.approvalId)) this.targets.set(t.approvalId, t);
        break;
      }
      case 'pr-description-readback': {
        const rb = r as unknown as PrDescriptionReadbackRecord;
        if (str(rb.approvalId) && str(rb.result, 20) && !this.readbacks.has(rb.approvalId)) this.readbacks.set(rb.approvalId, rb);
        break;
      }
      case 'pr-description-closure': {
        const c = r as unknown as PrDescriptionClosureRecord;
        if (str(c.approvalId) && str(c.reason, 40) && (c.closedVia === 'caller-session' || c.closedVia === 'chief-item' || c.closedVia === 'chief-reissued' || (c.closedVia === 'linked-replacement' && str(c.replacedBy)))
          && !this.closures.has(c.approvalId)) this.closures.set(c.approvalId, c);
        break;
      }
      case 'pr-description-suspicion-readback': {
        const q = r as unknown as PrDescriptionSuspicionReadbackRecord;
        if (!str(q.rawEditId, 200) || !str(q.repository, 200) || !Number.isSafeInteger(q.prNumber) || q.prNumber <= 0
          || !['unchanged', 'changed', 'no-baseline', 'unreadable'].includes(q.result)) break;
        const k = `${q.rawEditId}|${q.repository.toLowerCase()}#${q.prNumber}`;
        if (!this.suspicionReadbacks.has(k)) this.suspicionReadbacks.set(k, q);
        break;
      }
      case 'pr-description-chief-reissue': {
        const c = r as unknown as PrDescriptionChiefReissueRecord;
        if (!str(c.approvalId) || typeof c.chiefCapabilitySha !== 'string' || !/^[0-9a-f]{64}$/.test(c.chiefCapabilitySha)) break;
        if (c.outcome !== 'delivered') this.chiefReissues.set(c.approvalId, [...(this.chiefReissues.get(c.approvalId) ?? []), c.chiefCapabilitySha]);
        if (str(c.at, 40)) this.chiefReissueHistories.set(c.approvalId, [...(this.chiefReissueHistories.get(c.approvalId) ?? []), { at: c.at, delivered: c.outcome === 'delivered' }]);
        break;
      }
      case 'pr-description-waiting': {
        const w = r as unknown as PrDescriptionWaitingRecord;
        if (!str(w.waitId, 200) || !['waiting', 'retry', 'proposed', 'gave-up'].includes(w.state) || !str(w.repository, 200) || !Number.isSafeInteger(w.prNumber)
          || !str(w.toolName, 120) || typeof w.oldBodySha !== 'string') break;
        if (w.state === 'proposed' || w.state === 'gave-up') { this.waitingProposed.add(w.waitId); this.waitingClosed.set(w.waitId, w); break; }
        if (w.state === 'retry') {
          if (Number.isSafeInteger(w.attempt) && typeof w.nextAt === 'string' && Number.isFinite(Date.parse(w.nextAt))) {
            // The newest schedule wins: a higher attempt, or the same attempt rescheduled later (a full queue counts none).
            const prev = this.waitingRetries.get(w.waitId);
            if (!prev || (prev.attempt ?? 0) < (w.attempt ?? 0) || ((prev.attempt ?? 0) === (w.attempt ?? 0) && Date.parse(prev.nextAt ?? '') <= Date.parse(w.nextAt ?? ''))) this.waitingRetries.set(w.waitId, w);
          }
          break;
        }
        const keeps = typeof w.body === 'string' || (Array.isArray(w.parts) && w.parts.length >= 2 && w.parts.every((x) => typeof x === 'string'))
          || (w.bodyHeld === 'memory' && typeof w.bodySha === 'string');
        if (keeps && !this.waiting.has(w.waitId) && !this.keptPruned.has(w.waitId)) this.waiting.set(w.waitId, w);
        break;
      }
      case 'pr-description-caller-capability': {
        const c = r as unknown as PrDescriptionCallerCapabilityRecord;
        if (str(c.requestId) && typeof c.callerCapabilitySha === 'string' && /^[0-9a-f]{64}$/.test(c.callerCapabilitySha) && !this.callerCapabilities.has(c.requestId)) this.callerCapabilities.set(c.requestId, c.callerCapabilitySha);
        break;
      }
      case 'pr-description-readback-pending': {
        const p = r as unknown as PrDescriptionReadbackPendingRecord;
        if (!str(p.approvalId) || !str(p.readAt, 40) || !Number.isFinite(Date.parse(p.readAt))) break;
        const prev = this.readbackPendings.get(p.approvalId);
        if (!prev || p.at >= prev.at) this.readbackPendings.set(p.approvalId, p);
        this.readbackPendingCounts.set(p.approvalId, (this.readbackPendingCounts.get(p.approvalId) ?? 0) + 1);
        break;
      }
      case 'pr-description-canary-probe': {
        const p = r as unknown as PrDescriptionCanaryProbeRecord;
        if (!str(p.repository, 200) || (p.state !== 'probe-pass' && p.state !== 'half-open' && p.state !== 'write-corroborated') || !str(p.at, 40)) break;
        if (p.state === 'half-open' && !(typeof p.halfOpenUntil === 'string' && Number.isFinite(Date.parse(p.halfOpenUntil)))) break;
        const k = p.repository.toLowerCase();
        const list = this.canaryProbes.get(k) ?? [];
        list.push(p);
        list.sort((a, b) => a.at.localeCompare(b.at));
        if (list.length > CANARY_RECORDS_KEPT) list.splice(0, list.length - CANARY_RECORDS_KEPT);
        this.canaryProbes.set(k, list);
        break;
      }
      case 'pr-description-split': {
        const x = r as unknown as PrDescriptionSplitRecord;
        if (!str(x.splitId, 200) || !str(x.toolName, 200) || !str(x.repository, 200) || typeof x.prNumber !== 'number' || !str(x.oldBodySha, 64)
          || !Array.isArray(x.parts) || x.parts.length < 2 || !x.parts.every((b) => typeof b === 'string') || this.splits.has(x.splitId)) break;
        this.splits.set(x.splitId, x);
        break;
      }
      case 'pr-description-reinvoke': {
        const x = r as unknown as PrDescriptionReinvokeRecord;
        if (!str(x.approvalId) || !Number.isSafeInteger(x.attempt) || x.attempt < 1 || !str(x.nextAt, 40) || !Number.isFinite(Date.parse(x.nextAt))
          || !['sent', 'not-delivered', 'unreached'].includes(x.outcome) || !str(x.repository, 200) || typeof x.prNumber !== 'number') break;
        const list = this.reinvokeRecords.get(x.approvalId) ?? [];
        list.push(x);
        list.sort((a, b) => a.attempt - b.attempt || a.at.localeCompare(b.at));
        this.reinvokeRecords.set(x.approvalId, list);
        break;
      }
      case 'pr-description-baseline': this.foldClaim(r); break;
      case 'pr-description-baseline-release': {
        const x = r as unknown as PrDescriptionBaselineReleaseRecord;
        if (!str(x.approvalId) || (x.reason !== 'owner-replacement' && x.reason !== 'claimant-gone' && x.reason !== 'claim-timeout') || !str(x.releasedBy) || !str(x.repository, 200) || typeof x.prNumber !== 'number' || !str(x.oldBodySha, 64)) break;
        const list = this.baselineReleases.get(x.approvalId) ?? [];
        list.push(x);
        this.baselineReleases.set(x.approvalId, list);
        break;
      }
      case 'pr-description-readiness': {
        const x = r as unknown as PrDescriptionReadinessRecord;
        if (typeof x.ready === 'boolean' && str(x.holder, 200) && (!this.readiness || x.at >= this.readiness.at)) {
          const repositories = Array.isArray(x.repositories) ? x.repositories.filter((e): e is PrDescriptionRepositoryReadiness => !!e && typeof e === 'object'
            && str((e as PrDescriptionRepositoryReadiness).repository, 200) && typeof (e as PrDescriptionRepositoryReadiness).ready === 'boolean')
            .map((e) => ({ repository: e.repository, ready: e.ready, reasons: Array.isArray(e.reasons) ? e.reasons.filter((m): m is string => typeof m === 'string') : [], ...(e.observe === true && !e.ready ? { observe: true } : {}) })) : [];
          this.readiness = { ...x, reasons: Array.isArray(x.reasons) ? x.reasons : [], repositories };
        }
        break;
      }
      case 'pr-description-canary': {
        const c = r as unknown as PrDescriptionCanaryRecord;
        if (!foldableCanary(c)) break;
        const k = c.repository.toLowerCase();
        const list = this.canaries.get(k) ?? [];
        list.push(c);
        list.sort((a, b) => a.at.localeCompare(b.at));
        if (list.length > CANARY_RECORDS_KEPT) list.splice(0, list.length - CANARY_RECORDS_KEPT);
        this.canaries.set(k, list);
        break;
      }
      case 'pr-description-canary-pull': {
        const c = r as unknown as PrDescriptionCanaryPullRecord;
        if (!foldableCanaryPull(c)) break;
        const k = c.repository.toLowerCase();
        const list = this.canaryPulls.get(k) ?? [];
        list.push(c);
        list.sort((a, b) => a.at.localeCompare(b.at));
        if (list.length > CANARY_RECORDS_KEPT) list.splice(0, list.length - CANARY_RECORDS_KEPT);
        this.canaryPulls.set(k, list);
        break;
      }
      case 'pr-description-raw-edit': {
        const e = r as unknown as PrDescriptionRawEditRecord;
        if (!foldableRawEdit(e)) break;
        this.rawEditList.push(e);
        this.rawEditList.sort((a, b) => a.at.localeCompare(b.at));
        if (this.rawEditList.length > RAW_EDITS_KEPT) this.rawEditList.splice(0, this.rawEditList.length - RAW_EDITS_KEPT);
        break;
      }
    }
  }

  private foldClaim(r: TrustRecord): void {
    if (!str(r.approvalId) || !str(r.repository, 200) || typeof r.prNumber !== 'number' || !str(r.oldBodySha, 64)) return;
    const k = `${r.repository.toLowerCase()}#${r.prNumber}:${r.oldBodySha}`;
    const list = this.baselineClaims.get(k) ?? [];
    list.push({ approvalId: r.approvalId, repository: r.repository, prNumber: r.prNumber, oldBodySha: r.oldBodySha, leaseEpoch: typeof r.leaseEpoch === 'number' ? r.leaseEpoch : -1, ...(typeof r.claimant === 'string' ? { claimant: r.claimant } : {}), at: r.at });
    this.baselineClaims.set(k, list);
  }

  /** Section 3, F1: a dispatch resolution or a baseline claim is accepted only under the current lease epoch. */
  private fenceRefuses(recordType: TrustRecordType, fields: Record<string, unknown>): boolean {
    const fenced = recordType === 'pr-description-baseline' || (recordType === 'dispatch' && 'leaseEpoch' in fields) || (recordType === 'pr-description-resolution' && fields.outcome === 'dispatch');
    if (!fenced) return false;
    if (!this.leaseEpoch || typeof fields.leaseEpoch !== 'number' || !Number.isSafeInteger(fields.leaseEpoch)) return true;
    let current: number | null = null;
    try { current = this.leaseEpoch(); } catch { current = null; } // @silent-fallback-ok: an unreadable epoch refuses the write (fail closed)
    if (current === null || current !== fields.leaseEpoch) return true;
    // Round 8, fencing: a dispatch whose baseline claim was released (its claimant proven gone) is refused, so a claimant
    // that resumes after the release can never dispatch against a baseline another edit may now hold.
    if (recordType === 'pr-description-resolution' && typeof fields.approvalId === 'string'
      && (this.baselineReleases.get(fields.approvalId) ?? []).some((x) => (x.reason === 'claimant-gone' || x.reason === 'claim-timeout') && x.oldBodySha === fields.oldBodySha)) return true;
    return false;
  }

  async write(recordType: TrustRecordType, fields: Record<string, unknown>, recordKey?: string): Promise<{ ok: boolean; recordKey: string }> {
    const key = recordKey ?? `tj:${recordType}:${crypto.randomBytes(8).toString('hex')}`;
    // A former holder whose lease epoch has changed cannot write a dispatch or claim a baseline.
    if (this.fenceRefuses(recordType, fields)) return { ok: false, recordKey: key };
    // Records are immutable: a second write to an existing key is a failed write, never a success.
    // The key is reserved before the durable wait, so two concurrent writers of one key (two
    // identical calls racing for one approval) cannot both succeed.
    if (this.records.has(key) || this.pendingKeys.has(key)) return { ok: false, recordKey: key };
    this.pendingKeys.add(key);
    const rec = { minReader: 1, ...fields, recordType, at: (fields.at as string) ?? this.now().toISOString() } as TrustRecord;
    let ok = false;
    try { ok = await this.sink.append(key, rec); } finally { this.pendingKeys.delete(key); }
    if (ok) this.fold(key, rec);
    return { ok, recordKey: key };
  }

  // ── reads ──
  private withStatus<T extends RequestRecord>(r: T): T {
    const status = this.consumedRequestIds.has(r.requestId) ? 'consumed' : (this.closedRequests.get(r.requestId) ?? r.status);
    const declinedAt = status === 'declined' ? this.declinedAt.get(r.requestId) : undefined;
    return status === r.status ? r : { ...r, status, ...(declinedAt ? { declinedAt } : {}) };
  }
  /** Delivery metadata cannot replace request contents or supersede confirmed chat evidence. */
  private withCarrier<T extends RequestRecord>(r: T): T {
    const matches = !r.cardMessageId && this.requestCarriers.get(r.requestId)?.some((c) =>
      c.principal === r.principal && c.proposalHash === r.proposalHash && c.expiresAt === r.expiresAt);
    return matches && r.adapter !== 'device' ? { ...r, adapter: 'device' } : r;
  }
  request(id: string) { const r = this.requests.get(id); return r ? this.withStatus(this.withCarrier(r)) : null; }
  /** The session that raised a request, as that session named itself; a label, never proof. */
  requestOrigin(id: string) { return this.requestOrigins.get(id) ?? null; }
  requestConversation(id: string) { return this.requestConversations.get(id) ?? null; }
  openRequests() { return this.allRequests().filter((r) => r.status === 'open'); }
  allRequests() { return [...this.requests.values()].map((r) => this.withStatus(this.withCarrier(r))); }
  requestByCode(code: string) { return this.openRequests().find((r) => r.code === code) ?? null; }
  /** Message ids repeat across chats (a private card and a topic card), so a caller that knows the chat passes it. */
  requestByCard(adapter: AdapterKind, cardMessageId: string, chatId?: string) {
    const on = [...this.requests.values()].filter((x) => x.adapter === adapter && x.cardMessageId === cardMessageId && (chatId === undefined || x.cardChatId === chatId));
    const r = on.find((x) => !on.some((y) => y.againOf === x.requestId)); // a request asked again stands on the same card as the declined one
    return r ? this.withStatus(r) : null;
  }
  codeTaken(code: string) { return [...this.requests.values()].some((r) => r.code === code); }
  receipt(uniqueKey: string) { return this.receiptsByKey.get(uniqueKey) ?? null; }
  receiptConsumed(uniqueKey: string) {
    if (this.consumedReceiptKeys.has(uniqueKey)) return true;
    const rec = this.receiptsByKey.get(uniqueKey);
    return !!rec && this.consumedReceiptIds.has(rec.receiptId);
  }
  acceptance(principal: string, adapter: AdapterKind): AcceptanceRecord | null {
    const a = this.acceptances.get(`${principal}|${adapter}`);
    return a && !a.withdrawnAt && !this.withdrawnAcceptanceIds.has(a.acceptanceId) ? a : null;
  }
  acceptanceStatementSent(principal: string, adapter: AdapterKind) { return this.acceptanceSent.get(`${principal}|${adapter}`) ?? null; }
  consumption(id: string) { return this.consumptions.get(id) ?? null; }
  /** The one consumption of a request (its key is `tj:consumption:<requestId>`), or null. */
  consumptionOf(requestId: string) { return this.consumptionByRequest.get(requestId) ?? null; }
  /** True while a consumption of this request is recorded or being written right now. */
  requestConsumedOrPending(requestId: string) { return this.consumedRequestIds.has(requestId) || this.pendingKeys.has(`tj:consumption:${requestId}`); }
  /** The apply outcome recorded after a request's consumption, or null (with a consumption: `unknown`). */
  applyOutcome(requestId: string) { return this.outcomes.get(requestId) ?? null; }
  /** Consumptions that have no outcome yet (bound-board-policy-approval row 9 recovery reads this). */
  consumptionsWithoutOutcome(): ConsumptionRecord[] { return [...this.consumptions.values()].filter((c) => !this.outcomes.has(c.requestId)); }

  // ── device acceptances (app-trust-approval §A) ──
  private deviceAcceptanceCurrent(a: DeviceAcceptanceRecord): boolean { return !a.withdrawnAt && !this.withdrawnAcceptanceIds.has(a.acceptanceId); }
  /** The device's acceptance on record that is not withdrawn (the latest), or null. Key checks are the caller's. */
  deviceAcceptance(deviceId: string): DeviceAcceptanceRecord | null {
    const mine = [...this.deviceAcceptances.values()].filter((a) => a.deviceId === deviceId && this.deviceAcceptanceCurrent(a));
    mine.sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt));
    return mine.length ? mine[mine.length - 1] : null;
  }
  /** Every device acceptance not withdrawn. */
  currentDeviceAcceptances(): DeviceAcceptanceRecord[] { return [...this.deviceAcceptances.values()].filter((a) => this.deviceAcceptanceCurrent(a)); }
  /** Every device acceptance ever recorded, with `withdrawn` (newest first), for the record the devices show. */
  deviceAcceptanceHistory(): Array<DeviceAcceptanceRecord & { withdrawn: boolean }> {
    return [...this.deviceAcceptances.values()].map((a) => ({ ...a, withdrawn: !this.deviceAcceptanceCurrent(a) }))
      .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
  }
  /** True when this device has ever had an acceptance that is now withdrawn. */
  deviceAcceptanceWithdrawn(deviceId: string): boolean {
    return [...this.deviceAcceptances.values()].some((a) => a.deviceId === deviceId && !this.deviceAcceptanceCurrent(a));
  }
  deviceApproval(approvalId: string) { return this.deviceApprovals.get(approvalId) ?? null; }
  /** Unused approvals naming exactly this device, key and disclosure (expiry is the caller's check). */
  unusedDeviceApprovals(deviceId: string, keyFingerprint: string, disclosureHash: string): DeviceApprovalRecord[] {
    return [...this.deviceApprovals.values()].filter((a) => a.deviceId === deviceId && a.keyFingerprint === keyFingerprint
      && a.disclosureHash === disclosureHash && !this.usedDeviceApprovals.has(a.approvalId)
      && !this.pendingKeys.has(`tj:device-acceptance:approval:${a.approvalId}`));
  }
  changeLog(): ChangeLogRecord[] { return [...this.changes].sort((a, b) => a.at.localeCompare(b.at)); }
  /** Legacy grants for a kind key (empty when the kind has none). */
  legacyGrants(key: string) { return this.legacy.get(key) ?? []; }
  /** Every kind key holding a legacy grant from any machine. */
  legacyKeys(): string[] { return [...this.legacy.keys()]; }
  // ── pull request description edits (the description route spec) ──
  /**
   * The unused, unexpired description approval for this exact edit, whatever its baseline. Any approval
   * with a resolution (dispatch or void), or one being written right now, is used.
   */
  unusedDescriptionApproval(actionIdentity: string, now: Date = this.now()): PrDescriptionApprovalRecord | null {
    return (this.descriptionApprovals.get(actionIdentity) ?? []).find((a) => !this.usedDescriptionApprovals.has(a.approvalId)
      && !this.pendingKeys.has(`tj:pr-description-resolution:${a.approvalId}`) && new Date(a.expiresAt) > now) ?? null;
  }
  resolution(approvalId: string) { return this.resolutions.get(approvalId) ?? null; }
  /** How many claims this baseline has ever had (readable or not): the next claim's key generation. */
  baselineClaimCount(repository: string, prNumber: number, oldBodySha: string): number {
    return (this.baselineClaims.get(`${repository.toLowerCase()}#${prNumber}:${oldBodySha}`) ?? []).length;
  }
  /** True when a caller closure or an owner-approved replacement card released this dispatch's baseline claim. */
  private claimReleased(c: PrDescriptionBaselineClaimRecord): boolean {
    const closure = this.closures.get(c.approvalId);
    // A closure through either delivery's capability (the calling session's or the Chief of Staff's) releases the claim
    // when its reason says the edit is no longer wanted; `made-again` does not (a newer edit carries that change).
    if (closure && (closure.reason === 'superseded-by-person' || closure.reason === 'no-longer-wanted')) return true;
    return (this.baselineReleases.get(c.approvalId) ?? []).some((x) => x.prNumber === c.prNumber && x.oldBodySha === c.oldBodySha
      && x.repository.toLowerCase() === c.repository.toLowerCase());
  }
  /**
   * Section 3, One dispatch per baseline: whether another dispatch holds this baseline. Decided by evidence, never a clock.
   * A claim whose dispatch was never recorded (its resolution write failed, and is not being written now) holds nothing:
   * the call it belonged to was not admitted. A `match` readback releases at once. No readback holds (unsettled). A
   * `previous-text`, `mismatch` or `unknown` readback holds until a caller closure or an owner-approved replacement releases it.
   */
  baselineHold(repository: string, prNumber: number, oldBodySha: string, exceptApprovalId: string | null): BaselineHold {
    const holders: string[] = [];
    let settled = true;
    for (const c of this.baselineClaims.get(`${repository.toLowerCase()}#${prNumber}:${oldBodySha}`) ?? []) {
      if (c.approvalId === exceptApprovalId || holders.includes(c.approvalId)) continue;
      const res = this.resolutions.get(c.approvalId);
      const resolutionPending = this.pendingKeys.has(`tj:pr-description-resolution:${c.approvalId}`);
      // An unreadable resolution still marks the approval used: treat its claim as a dispatch (fail closed).
      const dispatched = res ? res.outcome === 'dispatch' : (resolutionPending || this.usedDescriptionApprovals.has(c.approvalId));
      if (!dispatched) continue;
      const rb = this.readbacks.get(c.approvalId);
      if (rb?.result === 'match') continue;
      if (!rb) { holders.push(c.approvalId); settled = false; continue; }
      if (this.claimReleased(c)) continue;
      holders.push(c.approvalId);
    }
    return { held: holders.length > 0, holders, settled: holders.length > 0 && settled };
  }
  /** Dispatch resolutions on one pull request, newest first. */
  dispatchesOn(repository: string, prNumber: number): PrDescriptionResolutionRecord[] {
    return [...this.resolutions.values()].filter((x) => x.outcome === 'dispatch' && x.prNumber === prNumber && x.repository.toLowerCase() === repository.toLowerCase())
      .sort((a, b) => b.at.localeCompare(a.at));
  }
  /**
   * Everything the readback reads, oldest first: dispatch resolutions, and small-edit targets whose
   * ordinary dispatch is durable (an orphan target never records an outcome).
   */
  descriptionReadables(): PrDescriptionReadable[] {
    const out: PrDescriptionReadable[] = [];
    for (const x of this.resolutions.values()) if (x.outcome === 'dispatch') out.push({ approvalId: x.approvalId, repository: x.repository, prNumber: x.prNumber, oldBodySha: x.oldBodySha, newBodySha: x.newBodySha, ...(x.caller ? { caller: x.caller } : {}), at: x.at });
    for (const t of this.targets.values()) if (this.dispatchedApprovals.has(t.approvalId) && !this.resolutions.has(t.approvalId)) out.push({ approvalId: t.approvalId, repository: t.repository, prNumber: t.prNumber, oldBodySha: null, newBodySha: t.newBodySha, ...(t.caller ? { caller: t.caller } : {}), at: t.at });
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }
  /** Readables with no readback yet: rebuilt from the records at boot and on lease acquisition. */
  pendingDescriptionReadbacks(): PrDescriptionReadable[] {
    return this.descriptionReadables().filter((x) => !this.readbacks.has(x.approvalId) && !this.pendingKeys.has(`tj:pr-description-readback:${x.approvalId}`));
  }
  readback(approvalId: string) { return this.readbacks.get(approvalId) ?? null; }
  allReadbacks(): PrDescriptionReadbackRecord[] { return [...this.readbacks.values()]; }
  closure(approvalId: string) { return this.closures.get(approvalId) ?? null; }
  allClosures(): PrDescriptionClosureRecord[] { return [...this.closures.values()]; }
  /** The latest readiness record, or null. */
  descriptionReadiness(): PrDescriptionReadinessRecord | null { return this.readiness; }
  /** One repository's canary records, oldest first (the most recent CANARY_RECORDS_KEPT). */
  canaryRecords(repository: string): PrDescriptionCanaryRecord[] { return [...(this.canaries.get(repository.toLowerCase()) ?? [])]; }
  /** One repository's pulled test-agent canary records, oldest pull first (the most recent CANARY_RECORDS_KEPT). */
  canaryPullRecords(repository: string): PrDescriptionCanaryPullRecord[] { return [...(this.canaryPulls.get(repository.toLowerCase()) ?? [])]; }
  /** The description approval a given card request produced (its consumption names the request), or null. */
  descriptionApprovalForRequest(actionIdentity: string, requestId: string): PrDescriptionApprovalRecord | null {
    return (this.descriptionApprovals.get(actionIdentity) ?? []).find((a) => this.consumptions.get(a.consumptionId)?.requestId === requestId) ?? null;
  }
  /** A description approval by its id, or null. */
  descriptionApprovalById(approvalId: string): PrDescriptionApprovalRecord | null {
    for (const list of this.descriptionApprovals.values()) { const a = list.find((x) => x.approvalId === approvalId); if (a) return a; }
    return null;
  }
  /** The calling session's closure capability sha for a card request, or null. */
  callerCapabilityFor(requestId: string): string | null { return this.callerCapabilities.get(requestId) ?? null; }
  /** Every caller capability sha on record, by request id. */
  allCallerCapabilities(): Map<string, string> { return new Map(this.callerCapabilities); }
  /** The scheduled later read for a readback, or null. */
  readbackPending(approvalId: string): PrDescriptionReadbackPendingRecord | null { return this.readbackPendings.get(approvalId) ?? null; }
  /** The suspicion readback recorded for one opaque raw edit on one pull request, or null. */
  suspicionReadback(rawEditId: string, repository: string, prNumber: number): PrDescriptionSuspicionReadbackRecord | null {
    return this.suspicionReadbacks.get(`${rawEditId}|${repository.toLowerCase()}#${prNumber}`) ?? null;
  }
  /**
   * The last known body sha of a pull request description (section 5): the newest readback that observed it, else the
   * newest dispatch's baseline (the live body read at that dispatch). Null when nothing ever read it.
   */
  lastKnownDescriptionSha(repository: string, prNumber: number): string | null {
    const repo = repository.toLowerCase();
    const reads = this.allReadbacks().filter((r) => r.repository.toLowerCase() === repo && r.prNumber === prNumber && typeof r.observedSha === 'string')
      .sort((a, b) => b.at.localeCompare(a.at));
    if (reads[0]?.observedSha) return reads[0].observedSha;
    const d = this.dispatchesOn(repository, prNumber).sort((a, b) => b.at.localeCompare(a.at))[0];
    return d?.oldBodySha ?? null;
  }
  /** The re-issued Chief capability sha256s for one result. */
  chiefReissueShas(approvalId: string): string[] { return [...(this.chiefReissues.get(approvalId) ?? [])]; }
  /** Round 9: when capabilities were re-issued for this result, and which reached the Chief (restart-loop backoff). */
  chiefReissueHistory(approvalId: string): Array<{ at: string; delivered: boolean }> { return [...(this.chiefReissueHistories.get(approvalId) ?? [])]; }
  /** Requests waiting on a held baseline that the server has not proposed yet. */
  waitingRequests(): PrDescriptionWaitingRecord[] { return [...this.waiting.values()].filter((w) => !this.waitingProposed.has(w.waitId)); }
  /**
   * Round 13: every kept request's original record, closed ones included. The re-invocation pass needs the closed
   * (`proposed`) ones: their card was approved and the approved body must reach the asking session. `waitingRequests()`
   * drops exactly those, so the pass built on it never re-invoked anyone.
   */
  keptRequestRecords(): PrDescriptionWaitingRecord[] { return [...this.waiting.values()]; }
  /**
   * Round 14, independent review: drops a CLOSED kept request from the in-memory index once nothing can use it again, so
   * the 30-second re-invocation pass does not scan all history. An open request is never dropped. Records are untouched:
   * the journal keeps them, and a restart folds them again until the first pass drops them.
   */
  pruneKeptRequest(waitId: string): boolean {
    if (!this.waitingClosed.has(waitId)) return false;
    this.keptPruned.add(waitId);
    return this.waiting.delete(waitId);
  }
  /** Round 14: true when an approval for this identity, written after `sinceIso`, has been used (dispatched or voided). */
  descriptionApprovalUsedSince(actionIdentity: string, sinceIso: string): boolean {
    const since = Date.parse(sinceIso);
    return (this.descriptionApprovals.get(actionIdentity) ?? []).some((a) => this.usedDescriptionApprovals.has(a.approvalId)
      && (!Number.isFinite(since) || Date.parse(a.at) >= since));
  }
  /** The latest failed attempt to propose a waiting request (round 7): its attempt number and when the next is due. */
  waitingRetry(waitId: string): { attempt: number; nextAt: number; outcome?: string; at: number } | null {
    const r = this.waitingRetries.get(waitId);
    return r ? { attempt: r.attempt ?? 0, nextAt: Date.parse(r.nextAt ?? ''), ...(typeof r.outcome === 'string' ? { outcome: r.outcome } : {}), at: Date.parse(r.at) } : null;
  }
  /** Round 8, Bounded Blast Radius: the open kept requests (not closed), their count and their bodies' UTF-8 bytes. */
  waitingOpenTotals(): { count: number; bytes: number } {
    let count = 0; let bytes = 0;
    for (const w of this.waitingRequests()) {
      if (this.waitingClosed.has(w.waitId)) continue;
      count += 1;
      const parts = (w as { parts?: unknown }).parts;
      bytes += typeof w.body === 'string' ? Buffer.byteLength(w.body) : Array.isArray(parts) ? Buffer.byteLength(JSON.stringify(parts)) : 0; // a legacy marker counts its record only
    }
    return { count, bytes };
  }
  /** A waiting request's terminal record (`proposed` or `gave-up`), if any. */
  waitingClosure(waitId: string): PrDescriptionWaitingRecord | null { return this.waitingClosed.get(waitId) ?? null; }
  /** How many deferred reads (reads only, never writes) this readback has scheduled past its give-up mark. */
  readbackPendingCount(approvalId: string): number { return this.readbackPendingCounts.get(approvalId) ?? 0; }
  /** One repository's canary probe records, oldest first. */
  canaryProbeRecords(repository: string): PrDescriptionCanaryProbeRecord[] { return [...(this.canaryProbes.get(repository.toLowerCase()) ?? [])]; }
  /** A split by id, or null. */
  split(splitId: string): PrDescriptionSplitRecord | null { return this.splits.get(splitId) ?? null; }
  /** Every server-carried split (round 9: the re-invocation walks their parts). */
  splitRecords(): PrDescriptionSplitRecord[] { return [...this.splits.values()]; }
  /** One approval's re-invocations, oldest first (round 9). */
  reinvokes(approvalId: string): PrDescriptionReinvokeRecord[] { return this.reinvokeRecords.get(approvalId) ?? []; }
  /**
   * Section 3, recovery index (J): baseline claims with no dispatch resolution (none recorded, none being written), not yet
   * released, older than `olderThanMs`. These are CANDIDATES only (round 8): age is never proof. The recovery index releases
   * one only when the caller proves its claimant can no longer dispatch, and the release then fences it (fenceRefuses).
   */
  orphanBaselineClaims(olderThanMs: number, now: Date = this.now()): PrDescriptionBaselineClaimRecord[] {
    const out: PrDescriptionBaselineClaimRecord[] = [];
    for (const list of this.baselineClaims.values()) for (const c of list) {
      if (this.resolutions.has(c.approvalId) || this.usedDescriptionApprovals.has(c.approvalId)) continue;
      if (this.pendingKeys.has(`tj:pr-description-resolution:${c.approvalId}`)) continue;
      if ((this.baselineReleases.get(c.approvalId) ?? []).some((x) => x.oldBodySha === c.oldBodySha)) continue;
      const t = Date.parse(c.at);
      if (!Number.isFinite(t) || now.getTime() - t < olderThanMs) continue;
      out.push(c);
    }
    return out;
  }
  /** Raw description edits the guard reported, oldest first (the most recent RAW_EDITS_KEPT). */
  rawEdits(): PrDescriptionRawEditRecord[] { return [...this.rawEditList]; }
  /** An approval for this exact action not yet used for a dispatch, if any. */
  /** One approval by its id, used or not. */
  actionApproval(actionIdentity: string, approvalId: string) { return (this.actionApprovals.get(actionIdentity) ?? []).find((a) => a.approvalId === approvalId) ?? null; }
  /** Who a task step was assigned to, and its one result (taskStep.ts). */
  taskStepUse(approvalId: string) { return this.taskStepUses.get(approvalId) ?? null; }
  taskStepDone(approvalId: string) { return this.taskStepResults.get(approvalId) ?? null; }
  unusedActionApproval(actionIdentity: string, now: Date = this.now()) {
    return (this.actionApprovals.get(actionIdentity) ?? []).find((a) => !this.dispatchedApprovals.has(a.approvalId)
      && !this.pendingKeys.has(`tj:dispatch:${a.approvalId}`)
      && (!a.expiresAt || new Date(a.expiresAt) > now)) ?? null;
  }

  /**
   * True when the kind's legacy grant on `machine` is unchanged: no change was committed after the one
   * the import observed (compared by change id, never by clocks across machines).
   */
  legacyUnchanged(key: string, machine: string): boolean {
    const mine = this.legacyGrants(key).filter((g) => g.machine === machine);
    if (!mine.length) return false;
    const last = this.lastChange(key);
    return (last?.changeId ?? null) === mine[mine.length - 1].afterChange;
  }
  /** Kinds whose legacy grant is still unchanged on at least one machine (what a joining machine may import). */
  unchangedLegacyKeys(): string[] {
    return this.legacyKeys().filter((k) => [...new Set(this.legacyGrants(k).map((g) => g.machine))].some((m) => this.legacyUnchanged(k, m)));
  }

  /** A key whose history this build cannot fully read: admission and rebuild treat it as "Ask me first". */
  hasUnreadableHistory(key: string): boolean { return this.unreadableKeys.has(key); }

  /** The last committed change for one key, or null when none was ever recorded. */
  lastChange(key: string): ChangeLogRecord | null {
    const all = this.changeLog().filter((c) => c.key === key);
    return all.length ? all[all.length - 1] : null;
  }
}
