/**
 * signedHelperPlacement — starting a topicless helper session on another of this agent's
 * machines over the signed mesh, with no shared API token
 * (docs/specs/signed-helper-placement.md).
 *
 * Why this exists. The two placement paths (POST /sessions/spawn with `placement: "auto"`
 * and POST /pool/heavy-work/spawn) forwarded a helper to a peer's own POST /sessions/spawn
 * carrying the ORIGIN machine's bearer. Machines hold independent local API bearers, so
 * that hop is refused and the refusal also took the peer out of every placement decision
 * (2026-12-12: the Mini answered signed reads and refused every placed helper, so eligible
 * helpers piled up on the Studio).
 *
 * The `helper-placement` verb replaces that hop:
 *  - WHO: the mesh envelope (signature, recipient binding, nonce, timestamp). The origin
 *    is the VERIFIED envelope sender; nothing in the command names one.
 *  - WHAT: only the fields the bearer forward already carried (name, prompt, workWeight,
 *    framework, model), plus a request id scoped to (origin, recipient).
 *  - ONCE: the receiver writes a durable row for (origin, request id) BEFORE admission.
 *    An exact duplicate answers the recorded outcome; the same id with other fields is
 *    refused; a row left `admitting` by a crash is reconciled against this machine's own
 *    session records before anything may start again.
 *  - ADMISSION: the receiver runs its own POST /sessions/spawn over loopback with its OWN
 *    bearer and `X-Instar-Placed: 1`, so validation, the rate limit, caps, resource
 *    admission and framework checks are the ordinary ones, and nothing is re-forwarded.
 *
 * Two switches, both off by default (Identity activation ruling, 2026-12-12 03:46 PT): SENDING
 * (the origin's routes) and RECEIVING (this handler). The receiver also explicitly authorizes
 * the verified origins and the placement scope (work weights) it accepts.
 *
 * Capability decides transport only. A peer that does not advertise
 * `seamlessnessFlags.signedHelperPlacement` is unavailable for remote placement while sending
 * is on; there is no bearer fallback. The receiver decides authorization and admission. Peer
 * answers are unsigned (SEC-114), so the origin never starts a helper locally on a refusal or
 * an unknown outcome; it reconciles the same request id instead.
 *
 * Pure logic + a small durable ledger. The HTTP loopback, the mesh client and the session
 * lookup are injected seams.
 */
// RULE 3: EXEMPT — HelperPlacementReceiver answers a signed mesh verb from a sibling machine; it reads no provider output or terminal state.

import crypto from 'node:crypto';
import fs from 'node:fs';
import type { MeshRpcClientResult } from './MeshRpcClient.js';
import type { ForwardOutcome } from './heavyWorkPlacement.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/**
 * Two switches, both off unless set to `true` (Identity activation ruling, 2026-12-12 03:46 PT):
 * SENDING a placed helper over the mesh, and RECEIVING one. Turning one on never turns the
 * other on. The ladder flag is the sending switch (the one whose use is measured).
 */
export const SIGNED_HELPER_PLACEMENT_SEND_FLAG_PATH = 'multiMachine.placement.signedPlacement.send.enabled';
export const SIGNED_HELPER_PLACEMENT_RECEIVE_FLAG_PATH = 'multiMachine.placement.signedPlacement.receive.enabled';
/** Kept as the ladder flag path name; it is the sending switch. */
export const SIGNED_HELPER_PLACEMENT_FLAG_PATH = SIGNED_HELPER_PLACEMENT_SEND_FLAG_PATH;

interface SignedPlacementConfigShape {
  multiMachine?: { placement?: { signedPlacement?: {
    send?: { enabled?: unknown };
    receive?: { enabled?: unknown; allowedOrigins?: unknown; allowedWorkWeights?: unknown };
  } } };
}

/** This machine may SEND a placed helper to a peer over the mesh. Off unless exactly `true`. */
export function signedPlacementSendEnabled(config: SignedPlacementConfigShape | null | undefined): boolean {
  return config?.multiMachine?.placement?.signedPlacement?.send?.enabled === true;
}

/**
 * What this machine, as a RECEIVER, has explicitly authorized: the verified origins (machine
 * ids) it accepts a placed helper from, and the placement scope (work weights) it accepts.
 * Empty lists authorize nothing. A non-string or malformed entry is dropped, never widened.
 */
export interface SignedPlacementReceivePolicy {
  enabled: boolean;
  allowedOrigins: ReadonlySet<string>;
  allowedWorkWeights: ReadonlySet<PlacementWorkWeight>;
}

const ORIGIN_ID_RE = /^[A-Za-z0-9_-]{1,160}$/;

export function signedPlacementReceivePolicy(config: SignedPlacementConfigShape | null | undefined): SignedPlacementReceivePolicy {
  const r = config?.multiMachine?.placement?.signedPlacement?.receive;
  const origins = Array.isArray(r?.allowedOrigins) ? r!.allowedOrigins as unknown[] : [];
  const weights = Array.isArray(r?.allowedWorkWeights) ? r!.allowedWorkWeights as unknown[] : [];
  return {
    enabled: r?.enabled === true,
    allowedOrigins: new Set(origins.filter((o): o is string => typeof o === 'string' && ORIGIN_ID_RE.test(o))),
    allowedWorkWeights: new Set(weights.filter((w): w is PlacementWorkWeight => w === 'light' || w === 'standard' || w === 'heavy')),
  };
}

/**
 * True when this machine accepts a placement from at least one origin for at least one weight.
 * This is what it advertises; the advert selects transport only and authorizes nothing.
 */
export function signedPlacementReceiveAdvertised(config: SignedPlacementConfigShape | null | undefined): boolean {
  const p = signedPlacementReceivePolicy(config);
  return p.enabled && p.allowedOrigins.size > 0 && p.allowedWorkWeights.size > 0;
}

export type PlacementWorkWeight = 'light' | 'standard' | 'heavy';

export interface HelperPlacementPayload {
  name: string;
  prompt: string;
  workWeight: PlacementWorkWeight;
  framework?: string;
  model?: string;
}

export interface HelperPlacementCommand extends HelperPlacementPayload {
  type: 'helper-placement';
  /** Minted by the origin; scoped to (verified origin, recipient). */
  requestId: string;
}

export const PLACEMENT_REQUEST_ID_RE = /^[A-Za-z0-9_-]{16,80}$/;
const PLACEMENT_NAME_RE = /^[a-zA-Z0-9_-]{1,200}$/;
const PLACEMENT_FIELDS: ReadonlySet<string> = new Set(['type', 'requestId', 'name', 'prompt', 'workWeight', 'framework', 'model']);
const SHORT_FIELD_RE = /^[A-Za-z0-9._:-]{1,120}$/;

export function mintPlacementRequestId(): string {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * The accepted, normalized payload of a command, or a short reason it is malformed.
 * A field outside the accepted set is refused, never dropped: what was signed is what runs.
 */
export function normalizePlacementCommand(cmd: unknown): { requestId: string; payload: HelperPlacementPayload } | string {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return 'not-an-object';
  const c = cmd as Record<string, unknown>;
  for (const k of Object.keys(c)) if (!PLACEMENT_FIELDS.has(k)) return `unsupported-field:${k.slice(0, 40)}`;
  if (typeof c.requestId !== 'string' || !PLACEMENT_REQUEST_ID_RE.test(c.requestId)) return 'bad-request-id';
  if (typeof c.name !== 'string' || !PLACEMENT_NAME_RE.test(c.name)) return 'bad-name';
  if (typeof c.prompt !== 'string' || c.prompt.length === 0 || c.prompt.length > 500_000) return 'bad-prompt';
  if (c.workWeight !== 'light' && c.workWeight !== 'standard' && c.workWeight !== 'heavy') return 'bad-work-weight';
  if (c.framework !== undefined && (typeof c.framework !== 'string' || !SHORT_FIELD_RE.test(c.framework))) return 'bad-framework';
  if (c.model !== undefined && (typeof c.model !== 'string' || !SHORT_FIELD_RE.test(c.model))) return 'bad-model';
  return {
    requestId: c.requestId as string,
    payload: {
      name: c.name as string,
      prompt: c.prompt as string,
      workWeight: c.workWeight as PlacementWorkWeight,
      ...(typeof c.framework === 'string' ? { framework: c.framework } : {}),
      ...(typeof c.model === 'string' ? { model: c.model } : {}),
    },
  };
}

/** Binds origin, recipient, operation and the normalized payload (never the request id). */
export function placementPayloadHash(origin: string, recipient: string, p: HelperPlacementPayload): string {
  return crypto.createHash('sha256')
    .update(JSON.stringify([origin, recipient, 'helper-placement', p.name, p.prompt, p.workWeight, p.framework ?? null, p.model ?? null]))
    .digest('hex');
}

// ── The receiver's durable request ledger ────────────────────────────────────

export type PlacementRowState = 'admitting' | 'started' | 'refused';

export interface PlacementRequestRow {
  origin: string;
  /** The machine that admitted it (this ledger's own machine). */
  recipient: string;
  requestId: string;
  payloadHash: string;
  name: string;
  state: PlacementRowState;
  /** When admission began (ISO). */
  at: string;
  /** The server process that began admission; another id means that process died mid-admission. */
  bootId: string;
  /** How many times admission was entered for this row (1, or 2 after a crash re-admission). */
  admissions: number;
  settledAt?: string;
  sessionId?: string | null;
  tmuxSession?: string | null;
  /** True when `started` was concluded from this machine's session records, not a spawn answer. */
  reconciled?: boolean;
  code?: string;
  error?: string;
  targetStatus?: number;
}

export const PLACEMENT_LEDGER_MAX = 500;
/**
 * A settled row is kept at least this long, so a delayed retry of the same request still
 * finds its outcome. A sender repeats a request id only inside one forward call (under a
 * minute); an hour also covers a slow link and clock skew between the two machines.
 */
export const PLACEMENT_ROW_MIN_KEEP_MS = 60 * 60_000;
/**
 * A row still `admitting` after this long is droppable. Nothing asks for it again: the
 * sender repeats a request id only inside one forward call, and its own reconciliation of an
 * unconfirmed hand-off reads the session list, not this row. Without an age, every
 * unconfirmed outcome would stay forever and the table would fill.
 */
export const PLACEMENT_UNSETTLED_KEEP_MS = 24 * 60 * 60_000;

/**
 * The receiver's admission ledger. It is authority ONLY for admissions on the machine that
 * wrote it (Identity ruling 03:46: the hardware-bound resource authorizes the receiver-local
 * admission ledger and grants no cross-host permission). The file is stamped with its
 * machine id; a ledger written by another machine (a restored or synced copy) is never read
 * as this machine's outcomes: it is reported through `loadError` and the receiver refuses.
 */
export class HelperPlacementLedger {
  private rows: Record<string, PlacementRequestRow> = {};
  /** Why the file could not be read at construction (null = read fine, or no file yet). */
  readonly loadError: string | null = null;

  constructor(private readonly file: string, readonly recipient: string, private readonly now: () => number = Date.now) {
    let raw: string | null = null;
    try { raw = fs.readFileSync(file, 'utf8'); } catch { raw = null; /* @silent-fallback-ok — no file yet: the first placement creates it */ }
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw) as { recipient?: unknown; rows?: Record<string, PlacementRequestRow> };
        if (!parsed || parsed.recipient !== recipient) {
          // Not this machine's ledger: never honored, never overwritten (kept for a person to read).
          this.loadError = 'ledger-of-another-machine';
          return;
        }
        if (typeof parsed.rows === 'object' && parsed.rows) this.rows = parsed.rows;
      } catch (err) {
        // Never silently replaced: kept aside and reported (the receiver refuses while this is set).
        this.loadError = err instanceof Error ? err.message : String(err);
        try { fs.renameSync(file, `${file}.corrupt-${this.now()}`); } catch { /* @silent-fallback-ok — reported through loadError */ }
      }
    }
  }

  static key(origin: string, requestId: string): string { return `${origin}\n${requestId}`; }

  get(origin: string, requestId: string): PlacementRequestRow | null {
    return this.rows[HelperPlacementLedger.key(origin, requestId)] ?? null;
  }

  size(): number { return Object.keys(this.rows).length; }

  /** True when a new row cannot fit even after dropping settled rows past their keep time. */
  isFull(): boolean {
    this.prune(PLACEMENT_LEDGER_MAX - 1);
    return this.size() >= PLACEMENT_LEDGER_MAX;
  }

  /** Write the `admitting` row. Durable before the caller starts admission. */
  begin(origin: string, requestId: string, payloadHash: string, name: string, bootId: string): PlacementRequestRow {
    this.prune(PLACEMENT_LEDGER_MAX - 1);
    const row: PlacementRequestRow = { origin, recipient: this.recipient, requestId, payloadHash, name, state: 'admitting', at: new Date(this.now()).toISOString(), bootId, admissions: 1 };
    // Saved before memory changes: a failed write leaves no row that claims an admission began.
    const next = { ...this.rows, [HelperPlacementLedger.key(origin, requestId)]: row };
    this.save(next);
    this.rows = next;
    return row;
  }

  patch(origin: string, requestId: string, patch: Partial<PlacementRequestRow>): PlacementRequestRow | null {
    const k = HelperPlacementLedger.key(origin, requestId);
    const row = this.rows[k];
    if (!row) return null;
    const next = { ...this.rows, [k]: { ...row, ...patch } };
    this.save(next);
    this.rows = next;
    return next[k];
  }

  /**
   * Dropped, oldest first: settled rows older than PLACEMENT_ROW_MIN_KEEP_MS, and rows still
   * `admitting` after PLACEMENT_UNSETTLED_KEEP_MS. Nothing younger is ever dropped.
   */
  private prune(limit: number): void {
    if (this.size() <= limit) return;
    const cutoff = this.now() - PLACEMENT_ROW_MIN_KEEP_MS;
    const unsettledCutoff = this.now() - PLACEMENT_UNSETTLED_KEEP_MS;
    const droppable = Object.entries(this.rows)
      .filter(([, r]) => (r.state === 'admitting' ? Date.parse(r.at) <= unsettledCutoff : Date.parse(r.settledAt ?? r.at) <= cutoff))
      .sort((a, b) => Date.parse(a[1].settledAt ?? a[1].at) - Date.parse(b[1].settledAt ?? b[1].at));
    for (const [k] of droppable) {
      if (this.size() <= limit) break;
      delete this.rows[k];
    }
  }

  private save(rows: Record<string, PlacementRequestRow>): void {
    SafeFsExecutor.atomicWriteFileSync(this.file, `${JSON.stringify({ v: 1, recipient: this.recipient, rows }, null, 2)}\n`, {
      mode: 0o600, operation: 'HelperPlacementLedger:save',
    });
  }
}

// ── The receiver ─────────────────────────────────────────────────────────────

export type HelperPlacementAnswer =
  | ({ ok: true; status: 'started'; requestId: string; name: string; sessionId: string | null; tmuxSession: string | null; duplicate: boolean; reconciled?: true } & SignedReceiptFields)
  | ({ ok: false; status: 'refused'; requestId: string | null; code: string; error?: string; targetStatus?: number; duplicate: boolean } & SignedReceiptFields)
  | { ok: false; status: 'unconfirmed'; requestId: string; detail: string };

// ── The receiver's signed terminal receipt (Identity follow-up, 2026-12-12 05:14 PT) ──

/**
 * A terminal outcome the RECEIVER signs with its own mesh key, bound to exactly one request:
 * the verified origin, the recipient, the request id and the hash of the normalized accepted
 * payload. Mesh answers are otherwise unsigned (SEC-114); only an answer carrying a receipt
 * that verifies against the recipient's REGISTERED key, for the origin's own request, is an
 * authenticated outcome. `ledger: true` says the outcome is recorded in the receiver's
 * admission ledger under that request id, so every later copy of the same request answers it
 * too (a refusal made before the ledger row, `ledger: false`, is terminal only for an answer
 * that no earlier unanswered copy of the request could still overtake).
 */
export interface PlacementReceipt {
  v: 1;
  op: 'helper-placement-outcome';
  origin: string;
  recipient: string;
  requestId: string;
  payloadHash: string;
  status: 'started' | 'refused';
  code: string | null;
  sessionId: string | null;
  ledger: boolean;
}

export interface SignedReceiptFields {
  receipt?: PlacementReceipt;
  /** Ed25519 signature by the recipient over `placementReceiptCanonical(receipt)`. */
  receiptSignature?: string;
}

/** Fixed field order, so signer and verifier hash the same bytes. */
export function placementReceiptCanonical(r: PlacementReceipt): string {
  return JSON.stringify([r.v, r.op, r.origin, r.recipient, r.requestId, r.payloadHash, r.status, r.code, r.sessionId, r.ledger]);
}

/** What the ORIGIN expects a receipt to be bound to (it computes every field itself). */
export interface PlacementReceiptExpectation {
  origin: string;
  recipient: string;
  requestId: string;
  payloadHash: string;
  /** Verify an Ed25519 signature against that machine's REGISTERED signing key. */
  verify: (canonical: string, signature: string, machineId: string) => boolean;
}

/**
 * The authenticated outcome of an answer, or null. Null for: no receipt, a signature that does
 * not verify against the RECIPIENT's registered key, or a receipt for any other origin,
 * recipient, request id or payload (a recorded outcome of another request is never this one's),
 * or a receipt whose status disagrees with the answer it rides on.
 */
export function verifyPlacementReceipt(answer: unknown, expect: PlacementReceiptExpectation): { status: 'started' | 'refused'; ledger: boolean; sessionId: string | null } | null {
  if (!answer || typeof answer !== 'object') return null;
  const a = answer as SignedReceiptFields & { status?: unknown };
  const r = a.receipt;
  const signature = a.receiptSignature;
  if (!r || typeof r !== 'object' || typeof signature !== 'string') return null;
  if (r.v !== 1 || r.op !== 'helper-placement-outcome') return null;
  if (r.origin !== expect.origin || r.recipient !== expect.recipient || r.requestId !== expect.requestId || r.payloadHash !== expect.payloadHash) return null;
  if ((r.status !== 'started' && r.status !== 'refused') || r.status !== a.status) return null;
  if (typeof r.ledger !== 'boolean') return null;
  let ok = false;
  try { ok = expect.verify(placementReceiptCanonical(r), signature, expect.recipient); } catch { ok = false; /* @silent-fallback-ok — an unverifiable receipt is no receipt: the outcome stays unauthenticated */ }
  return ok ? { status: r.status, ledger: r.ledger, sessionId: typeof r.sessionId === 'string' ? r.sessionId : null } : null;
}

export interface HelperPlacementReceiverDeps {
  /**
   * The RECEIVING switch and what it authorizes (verified origins, work weights), read per
   * request so a change applies to the next command. The sending switch is never read here.
   */
  policy: () => SignedPlacementReceivePolicy;
  selfMachineId: string;
  /** Unique per server process; a row begun under another id belongs to a process that died. */
  bootId: string;
  ledger: HelperPlacementLedger;
  /**
   * This machine's ordinary admission: its own POST /sessions/spawn over loopback with its
   * own bearer and `X-Instar-Placed: 1` (never re-forwarded). Must not throw.
   */
  admit: (payload: HelperPlacementPayload) => Promise<ForwardOutcome>;
  /**
   * A session record of this machine with that helper name that began inside
   * [`sinceMs`, `untilMs`] (any status: a helper that already finished still counts), or null.
   */
  findSession: (name: string, sinceMs: number, untilMs: number) => { id: string | null; tmuxSession: string | null } | null;
  /** New admissions one origin may begin per minute (default 6). Duplicates are not counted. */
  maxAdmissionsPerOriginPerMinute?: number;
  /**
   * Sign a terminal receipt with THIS machine's mesh signing key. Absent (or throwing): answers
   * carry no receipt, and the origin keeps the helper's name held and reconciles.
   */
  signReceipt?: (canonical: string) => string;
  now?: () => number;
  log?: (line: string) => void;
}

/** Clock slack when matching a session record to the row that admitted it. */
export const PLACEMENT_RECONCILE_SLACK_MS = 5_000;
/**
 * How long after its row a session may have begun and still be that row's helper. Admission
 * is one loopback call bounded well under a minute; ten minutes covers a spawn that finished
 * after its caller gave up. A same-name session begun later is someone else's.
 */
export const PLACEMENT_RECONCILE_WINDOW_MS = 10 * 60_000;
/** Below the spawn route's own shared limit (10 a minute), so one origin cannot use it all. */
export const PLACEMENT_ORIGIN_ADMISSIONS_PER_MINUTE = 6;

export class HelperPlacementReceiver {
  private readonly inflight = new Map<string, { hash: string; done: Promise<HelperPlacementAnswer> }>();
  /** Start times of new admissions in the last minute, per origin. */
  private readonly recentAdmissions = new Map<string, number[]>();
  constructor(private readonly d: HelperPlacementReceiverDeps) {}

  private log(line: string): void {
    try { this.d.log?.(`[helper-placement] ${line}`); } catch { /* @silent-fallback-ok — a log failure never changes an answer */ }
  }

  private recorded(row: PlacementRequestRow): HelperPlacementAnswer {
    if (row.state === 'started') {
      return { ok: true, status: 'started', requestId: row.requestId, name: row.name, sessionId: row.sessionId ?? null, tmuxSession: row.tmuxSession ?? null, duplicate: true, ...(row.reconciled ? { reconciled: true as const } : {}) };
    }
    return { ok: false, status: 'refused', requestId: row.requestId, code: row.code ?? 'refused', ...(row.error ? { error: row.error } : {}), ...(typeof row.targetStatus === 'number' ? { targetStatus: row.targetStatus } : {}), duplicate: true };
  }

  private nowMs(): number { return (this.d.now ?? Date.now)(); }

  /** The session this row's admission began, read from this machine's own session records. */
  private sessionOf(row: PlacementRequestRow): { id: string | null; tmuxSession: string | null } | null {
    const at = Date.parse(row.at);
    return this.d.findSession(row.name, at - PLACEMENT_RECONCILE_SLACK_MS, at + PLACEMENT_RECONCILE_WINDOW_MS);
  }

  /**
   * Record an outcome. A failed write never changes the answer (what happened, happened): the
   * row stays `admitting`, and a later retry reconciles it from the session records.
   */
  private settle(origin: string, requestId: string, patch: Partial<PlacementRequestRow>): void {
    try {
      this.d.ledger.patch(origin, requestId, { ...patch, settledAt: new Date(this.nowMs()).toISOString() });
    } catch (err) {
      // @silent-fallback-ok — logged; the answer is what happened, and the row stays `admitting` for a later reconcile
      this.log(`could not record the outcome of ${requestId.slice(0, 8)} from ${origin}: ${err instanceof Error ? err.message.slice(0, 120) : 'write failed'}`);
    }
  }

  /** Did the session this row admitted start? Reads this machine's own session records. */
  private reconcile(row: PlacementRequestRow): HelperPlacementAnswer | null {
    const found = this.sessionOf(row);
    if (!found) return null;
    this.settle(row.origin, row.requestId, { state: 'started', sessionId: found.id, tmuxSession: found.tmuxSession, reconciled: true });
    this.log(`reconciled ${row.name} from ${row.origin}: started (${found.id ?? 'no id'})`);
    return { ok: true, status: 'started', requestId: row.requestId, name: row.name, sessionId: found.id, tmuxSession: found.tmuxSession, duplicate: true, reconciled: true };
  }

  /** True when this origin may begin one more new admission this minute (and counts it). */
  private underOriginLimit(origin: string): boolean {
    const now = this.nowMs();
    const recent = (this.recentAdmissions.get(origin) ?? []).filter((t) => now - t < 60_000);
    const max = this.d.maxAdmissionsPerOriginPerMinute ?? PLACEMENT_ORIGIN_ADMISSIONS_PER_MINUTE;
    if (recent.length >= max) { this.recentAdmissions.set(origin, recent); return false; }
    recent.push(now);
    this.recentAdmissions.set(origin, recent);
    return true;
  }

  /**
   * One verified, authorized command. `sender` is the envelope's verified sender: the
   * origin is never read from the command.
   */
  async handle(cmd: unknown, sender: string): Promise<HelperPlacementAnswer> {
    return this.withReceipt(await this.answer(cmd, sender), cmd, sender);
  }

  /**
   * Attach the signed receipt to a terminal answer whose request parses (so its payload hash is
   * known). An unconfirmed answer is never signed: it is not an outcome.
   */
  private withReceipt(a: HelperPlacementAnswer, cmd: unknown, sender: string): HelperPlacementAnswer {
    if (a.status === 'unconfirmed' || !this.d.signReceipt) return a;
    const parsed = normalizePlacementCommand(cmd);
    // A refusal made before the command was read (switch off, origin not listed) names no request
    // id; it is still this request's terminal answer, so it is signed for the parsed id.
    if (typeof parsed === 'string' || (a.requestId !== null && a.requestId !== parsed.requestId)) return a;
    const payloadHash = placementPayloadHash(sender, this.d.selfMachineId, parsed.payload);
    let row: PlacementRequestRow | null = null;
    try { row = this.d.ledger.loadError ? null : this.d.ledger.get(sender, parsed.requestId); } catch { row = null; /* @silent-fallback-ok — no row read = not recorded (ledger: false) */ }
    // A refusal while this request is being admitted, or whose row records something else (a
    // policy flip refuses before the row lookup), is not this request's terminal outcome: unsigned.
    if (a.status === 'refused' && row && row.payloadHash === payloadHash && row.state !== 'refused') return a;
    if (a.status === 'refused' && this.inflight.has(HelperPlacementLedger.key(sender, parsed.requestId))) return a;
    const receipt: PlacementReceipt = {
      v: 1, op: 'helper-placement-outcome', origin: sender, recipient: this.d.selfMachineId,
      requestId: parsed.requestId, payloadHash, status: a.status,
      code: a.status === 'refused' ? a.code : null,
      sessionId: a.status === 'started' ? a.sessionId : null,
      ledger: !!row && row.payloadHash === payloadHash && row.state === a.status,
    };
    try {
      return { ...a, receipt, receiptSignature: this.d.signReceipt(placementReceiptCanonical(receipt)) };
    } catch (err) {
      // @silent-fallback-ok — logged; an unsigned answer leaves the origin holding the name and reconciling
      this.log(`could not sign the receipt for ${parsed.requestId.slice(0, 8)} from ${sender}: ${err instanceof Error ? err.message.slice(0, 120) : 'sign failed'}`);
      return a;
    }
  }

  private async answer(cmd: unknown, sender: string): Promise<HelperPlacementAnswer> {
    let policy: SignedPlacementReceivePolicy;
    try { policy = this.d.policy(); } catch { policy = { enabled: false, allowedOrigins: new Set<string>(), allowedWorkWeights: new Set<PlacementWorkWeight>() }; /* @silent-fallback-ok — an unreadable policy authorizes nothing (refused below) */ }
    if (!policy.enabled) return { ok: false, status: 'refused', requestId: null, code: 'signed-placement-off', duplicate: false };
    // The receiver authorizes the VERIFIED origin explicitly. Being a signed, registered peer of
    // this agent is not enough; nothing is read, recorded or admitted for an unlisted origin.
    if (!policy.allowedOrigins.has(sender)) {
      this.log(`refused a placement from ${sender}: origin not authorized on this machine`);
      return { ok: false, status: 'refused', requestId: null, code: 'origin-not-authorized', duplicate: false };
    }
    const parsed = normalizePlacementCommand(cmd);
    if (typeof parsed === 'string') return { ok: false, status: 'refused', requestId: null, code: 'malformed', error: parsed, duplicate: false };
    // Placement scope: the work weights this receiver accepts. Checked before the ledger, so an
    // out-of-scope request leaves no row and uses none of the origin's admissions.
    if (!policy.allowedWorkWeights.has(parsed.payload.workWeight)) {
      return { ok: false, status: 'refused', requestId: parsed.requestId, code: 'scope-not-authorized', error: `work weight ${parsed.payload.workWeight} not accepted here`, duplicate: false };
    }
    if (this.d.ledger.recipient !== this.d.selfMachineId) return { ok: false, status: 'refused', requestId: parsed.requestId, code: 'ledger-unreadable', error: 'ledger-of-another-machine', duplicate: false };
    if (this.d.ledger.loadError) return { ok: false, status: 'refused', requestId: parsed.requestId, code: 'ledger-unreadable', error: this.d.ledger.loadError.slice(0, 120), duplicate: false };
    const { requestId, payload } = parsed;
    const hash = placementPayloadHash(sender, this.d.selfMachineId, payload);
    const key = HelperPlacementLedger.key(sender, requestId);

    // The same request is being admitted right now (a retry after a lost reply): one outcome for both.
    const running = this.inflight.get(key);
    if (running) {
      if (running.hash !== hash) return { ok: false, status: 'refused', requestId, code: 'request-id-reused', duplicate: false };
      const a = await running.done;
      return a.status === 'unconfirmed' ? a : { ...a, duplicate: true };
    }

    const row = this.d.ledger.get(sender, requestId);
    if (row) {
      if (row.payloadHash !== hash) return { ok: false, status: 'refused', requestId, code: 'request-id-reused', duplicate: false };
      if (row.state !== 'admitting') return this.recorded(row);
      // Admission began and no outcome was recorded. First: did the session start?
      const started = this.reconcile(row);
      if (started) return started;
      // Same process: the earlier admission answered "unknown" and may still be starting. Never start a second.
      if (row.bootId === this.d.bootId) return { ok: false, status: 'unconfirmed', requestId, detail: 'admission-outcome-unknown' };
      // Another process began it and died. Nothing of that admission can still be running, and no
      // session record exists: admit once more. A helper that did start is caught by the session
      // name check inside admission (answered `session-exists`, handled below).
      if (row.admissions >= 2) return { ok: false, status: 'unconfirmed', requestId, detail: 'admission-interrupted-twice' };
      let readmit: PlacementRequestRow | null;
      try {
        readmit = this.d.ledger.patch(sender, requestId, { bootId: this.d.bootId, admissions: row.admissions + 1 });
      } catch {
        // @silent-fallback-ok — answered as a typed result; the second admission is not entered unrecorded
        return { ok: false, status: 'unconfirmed', requestId, detail: 'ledger-write-failed' };
      }
      this.log(`re-admitting ${row.name} from ${sender} after an interrupted admission`);
      return this.run(key, hash, sender, requestId, payload, readmit ?? row);
    }

    if (this.d.ledger.isFull()) return { ok: false, status: 'refused', requestId, code: 'ledger-full', duplicate: false };
    if (!this.underOriginLimit(sender)) return { ok: false, status: 'refused', requestId, code: 'origin-rate-limited', duplicate: false };
    try {
      this.d.ledger.begin(sender, requestId, hash, payload.name, this.d.bootId);
    } catch (err) {
      // @silent-fallback-ok — answered as a typed refusal and logged.
      // Nothing was admitted and no row claims otherwise: a definite refusal.
      this.log(`could not write the request row for ${payload.name} from ${sender}: ${err instanceof Error ? err.message.slice(0, 120) : 'write failed'}`);
      return { ok: false, status: 'refused', requestId, code: 'ledger-write-failed', duplicate: false };
    }
    return this.run(key, hash, sender, requestId, payload, null);
  }

  /** `readmission` is the row of an interrupted admission being entered once more, else null. */
  private run(key: string, hash: string, sender: string, requestId: string, payload: HelperPlacementPayload, readmission: PlacementRequestRow | null): Promise<HelperPlacementAnswer> {
    const done = this.admitOnce(sender, requestId, payload, readmission).finally(() => {
      if (this.inflight.get(key)?.done === done) this.inflight.delete(key);
    });
    this.inflight.set(key, { hash, done });
    return done;
  }

  private async admitOnce(sender: string, requestId: string, payload: HelperPlacementPayload, readmission: PlacementRequestRow | null): Promise<HelperPlacementAnswer> {
    let out: ForwardOutcome;
    try {
      out = await this.d.admit(payload);
    } catch (err) {
      // @silent-fallback-ok — carried in the typed `unconfirmed` answer
      out = { kind: 'unconfirmed', status: null, detail: err instanceof Error ? err.message.slice(0, 200) : 'admission-threw' };
    }
    // A request-timeout answer (408) comes from the server's timeout middleware while the spawn
    // handler keeps running: the helper may still start. Unknown, never a refusal.
    if (out.kind === 'refused' && out.status === 408) out = { kind: 'unconfirmed', status: 408, detail: 'admission-timed-out' };
    if (out.kind === 'started') {
      const b = out.body as { id?: unknown; tmuxSession?: unknown };
      const sessionId = typeof b.id === 'string' ? b.id : null;
      const tmuxSession = typeof b.tmuxSession === 'string' ? b.tmuxSession : null;
      this.settle(sender, requestId, { state: 'started', sessionId, tmuxSession });
      this.log(`started ${payload.name} from ${sender} (${sessionId ?? 'no id'})`);
      return { ok: true, status: 'started', requestId, name: payload.name, sessionId, tmuxSession, duplicate: false };
    }
    if (out.kind === 'refused') {
      const code = out.code ?? `http-${out.status}`;
      const found = readmission && code === 'session-exists' ? this.sessionOf(readmission) : null;
      if (found) {
        // The interrupted admission did start the helper: a session of that name began inside
        // the row's window. A same-name session from BEFORE the row is someone else's, and is
        // the ordinary `session-exists` refusal below.
        this.settle(sender, requestId, { state: 'started', sessionId: found.id, tmuxSession: found.tmuxSession, reconciled: true });
        this.log(`re-admission of ${payload.name} from ${sender} found it already running`);
        return { ok: true, status: 'started', requestId, name: payload.name, sessionId: found.id, tmuxSession: found.tmuxSession, duplicate: true, reconciled: true };
      }
      if (readmission && code === 'session-exists') {
        // A session of that name exists and no record ties it to this row: it may be the
        // interrupted admission's helper (record not written) or someone else's. Neither
        // "started" nor "refused" is known, and a refusal would let the sender start a copy.
        this.log(`re-admission of ${payload.name} from ${sender} met a session of that name it cannot attribute`);
        return { ok: false, status: 'unconfirmed', requestId, detail: 'session-exists-not-attributed' };
      }
      const error = typeof out.body.error === 'string' ? out.body.error.slice(0, 300) : undefined;
      this.settle(sender, requestId, { state: 'refused', code, ...(error ? { error } : {}), targetStatus: out.status });
      this.log(`refused ${payload.name} from ${sender}: ${code}`);
      return { ok: false, status: 'refused', requestId, code, ...(error ? { error } : {}), targetStatus: out.status, duplicate: false };
    }
    // Unknown: the row stays `admitting`. A retry reconciles; this process never admits it again.
    this.log(`admission outcome unknown for ${payload.name} from ${sender}: ${out.detail}`);
    return { ok: false, status: 'unconfirmed', requestId, detail: out.detail };
  }
}

// ── The sender ───────────────────────────────────────────────────────────────

/** The mesh send seam's error when it holds no address for a machine (nothing was sent). */
export const NO_MESH_ADDRESS = 'no known address for that machine';

/**
 * How a peer's answer is read into the outcome both placement paths already handle. With an
 * expectation, a started/refused outcome whose signed receipt verifies for THIS request is
 * marked `authenticated` (and `recorded` when the receiver's ledger holds it).
 */
export function placementAnswerToOutcome(result: unknown, expect?: PlacementReceiptExpectation): ForwardOutcome {
  const out = placementAnswerToOutcomeUnsigned(result);
  if (!expect || out.kind === 'unconfirmed') return out;
  const v = verifyPlacementReceipt(result, expect);
  if (!v || v.status !== out.kind) return out;
  // A start is authenticated only for the session id the receipt signed.
  if (out.kind === 'started' && v.sessionId !== ((out.body as { id?: unknown }).id ?? null)) return out;
  return { ...out, authenticated: true, recorded: v.ledger };
}

function placementAnswerToOutcomeUnsigned(result: unknown): ForwardOutcome {
  const a = result as Partial<HelperPlacementAnswer> | null | undefined;
  if (a && a.ok === true && a.status === 'started') {
    const s = a as Extract<HelperPlacementAnswer, { status: 'started' }>;
    return {
      kind: 'started', status: 201,
      body: {
        name: s.name, requestId: s.requestId, placedVia: 'signed',
        ...(typeof s.sessionId === 'string' ? { id: s.sessionId } : {}),
        ...(typeof s.tmuxSession === 'string' ? { tmuxSession: s.tmuxSession } : {}),
        ...(s.reconciled ? { reconciled: true } : {}),
      },
    };
  }
  if (a && a.ok === false && a.status === 'refused') {
    const r = a as Extract<HelperPlacementAnswer, { status: 'refused' }>;
    const code = typeof r.code === 'string' ? r.code : 'refused';
    return { kind: 'refused', status: typeof r.targetStatus === 'number' ? r.targetStatus : 409, body: { error: typeof r.error === 'string' ? r.error : code, code, placedVia: 'signed' }, code };
  }
  if (a && a.ok === false && a.status === 'unconfirmed') {
    return { kind: 'unconfirmed', status: null, detail: typeof (a as { detail?: unknown }).detail === 'string' ? (a as { detail: string }).detail : 'unconfirmed' };
  }
  return { kind: 'unconfirmed', status: null, detail: 'unreadable-placement-answer' };
}

/**
 * Send one helper to one peer over the signed mesh. One request id for every attempt, so a
 * lost reply is retried as an exact duplicate and the peer answers its recorded outcome.
 * A typed mesh rejection (signature, recipient, authorization, fence, no handler) on the first
 * answered attempt means the peer admitted nothing: a refusal. An untyped failure, or a
 * rejection after an unanswered attempt, is unconfirmed. There is no bearer hop on any outcome.
 *
 * `no-address` means nothing left this machine (the mesh holds no address for the peer); it is
 * the only answer a caller may start the helper locally on. Every peer answer is unsigned
 * (SEC-114): a refusal or an unknown outcome never authorizes a local launch, and the same
 * request id is asked again to reconcile (`afterUnanswered: true` on that later call).
 */
export async function forwardSignedPlacement(o: {
  machineId: string;
  send: (machineId: string, command: HelperPlacementCommand, timeoutMs: number) => Promise<MeshRpcClientResult>;
  body: Record<string, unknown>;
  requestId?: string;
  attempts?: number;
  timeoutMs?: number;
  retryGapMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** An earlier call with this request id went unanswered (a reconcile): a rejection is never read as a refusal. */
  afterUnanswered?: boolean;
  /**
   * This machine's own mesh id and a verifier against a peer's REGISTERED signing key. With
   * them, an answer whose receipt verifies for this exact request is marked `authenticated`.
   * Without them, no outcome is authenticated (the origin holds the name and reconciles).
   */
  receipts?: { origin: string; verify: PlacementReceiptExpectation['verify'] };
}): Promise<ForwardOutcome | 'no-address'> {
  const requestId = o.requestId ?? mintPlacementRequestId();
  const parsed = normalizePlacementCommand({ ...o.body, type: 'helper-placement', requestId });
  if (typeof parsed === 'string') return { kind: 'refused', status: 400, body: { error: parsed, code: 'malformed' }, code: 'malformed' };
  const command: HelperPlacementCommand = { type: 'helper-placement', requestId, ...parsed.payload };
  const expect: PlacementReceiptExpectation | undefined = o.receipts
    ? { origin: o.receipts.origin, recipient: o.machineId, requestId, payloadHash: placementPayloadHash(o.receipts.origin, o.machineId, parsed.payload), verify: o.receipts.verify }
    : undefined;
  // Defaults: 2 attempts of 12 s with a 2 s gap = 26 s at most, inside the 30 s request
  // timeout of the route whose caller is waiting.
  const attempts = Math.max(1, o.attempts ?? 2);
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let last: ForwardOutcome = { kind: 'unconfirmed', status: null, detail: 'not-sent' };
  // True once an attempt left this machine without an answer: the peer may have admitted it.
  let mayHaveArrived = o.afterUnanswered === true;
  for (let i = 0; i < attempts; i++) {
    // Increasing gap between attempts (2 s, 4 s, ...).
    if (i > 0) await sleep((o.retryGapMs ?? 2_000) * 2 ** (i - 1));
    let res: MeshRpcClientResult;
    try {
      res = await o.send(o.machineId, command, o.timeoutMs ?? 12_000);
    } catch (err) {
      // @silent-fallback-ok — every path below returns a typed outcome the caller reports
      // The mesh has no address for that machine: nothing left this machine.
      if (err instanceof Error && err.message === NO_MESH_ADDRESS && !mayHaveArrived) return 'no-address';
      // No reply: the peer may have admitted it. Ask again with the same request id.
      last = { kind: 'unconfirmed', status: null, detail: err instanceof Error ? (err.name === 'AbortError' ? 'timed out' : err.message.slice(0, 200)) : 'transport-error' };
      mayHaveArrived = true;
      continue;
    }
    if (!res.ok) {
      // A fresh nonce is minted per attempt, so this is never this request's own replay.
      const typed = typeof res.reason === 'string' && res.reason.length > 0;
      const reason = typed ? (res.reason as string) : `http-${res.status}`;
      // Only the dispatcher's own typed rejection proves the handler never ran. A bare status
      // (a 408 from a timeout middleware while the handler keeps running, any 5xx) proves nothing.
      if (!typed || (res.status >= 500 && res.status !== 501)) { last = { kind: 'unconfirmed', status: res.status, detail: reason }; mayHaveArrived = true; continue; }
      // A rejection proves only that THIS attempt admitted nothing. After an earlier attempt
      // went unanswered, the helper may already be running: that stays unconfirmed.
      if (mayHaveArrived) return { kind: 'unconfirmed', status: res.status, detail: `mesh:${reason} after an unanswered attempt` };
      const code = `mesh:${reason}`;
      return { kind: 'refused', status: res.status, body: { error: code, code, placedVia: 'signed' }, code };
    }
    last = placementAnswerToOutcome(res.result, expect);
    // An answered `unconfirmed` means the receiver may be admitting this request right now: a
    // later pre-ledger refusal of the same request is then not final either.
    if (last.kind === 'unconfirmed') mayHaveArrived = true;
    // A refusal made before the receiver's ledger row is final only if no earlier copy of this
    // request can still arrive and be admitted: after an unanswered attempt it is not authenticated.
    if (last.kind === 'refused' && last.authenticated && !last.recorded && mayHaveArrived) last = { ...last, authenticated: false };
    if (last.kind !== 'unconfirmed') return last;
  }
  return last;
}
