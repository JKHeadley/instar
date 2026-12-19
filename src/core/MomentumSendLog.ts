/**
 * Project Momentum S10: the independent send log (docs/specs/project-momentum-s10-continuation.md §4.1, GPT r4-5).
 *
 * `double-nudge` depends on receipts, so it is cross-checked without them:
 * - every text typed into a project session is logged at the literal-send funnel (`tmuxLiteralSend.noteLiteralSend`),
 *   one row per whole send, in `project-momentum/sends/`: `{ sendId, session, source, deliveryId?, kind, at }`. `source`
 *   is `reserved` when it came through the reservation's inject and `unreserved` otherwise;
 * - each send is attributed to a turn from turn boundaries observed independently of receipts (the Codex envelope
 *   records, the Claude Stop events and prompt records, all captured on this machine): a send belongs to the turn that
 *   opened after it and before the next turn end, except a send matched to a `queued_command` record, which belongs to
 *   the turn already running when it was queued (internal P4);
 * - two automated sends attributed to one turn are `double-send`; a send whose turn cannot be determined is
 *   `unattributed-send`, never folded into either count;
 * - separately, the capture counts automated prefixes in user records; a prefix with no matching send row is
 *   `prefix-without-send`.
 *
 * Signal only: nothing here blocks, delays or alters a send.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import type { LiteralSendEvent } from './tmuxLiteralSend.js';

/** The automated prefixes the transcript audit counts (§4.1): the Chief of Staff's, Momentum's and the stopgap's. */
export const AUTOMATED_PREFIXES = ['[chief-of-staff automated', '[project-momentum automated', '[momentum-wake', 'idle with open work', 'Project Alignment check'] as const;

export function isAutomatedText(text: string): boolean { return AUTOMATED_PREFIXES.some((p) => text.includes(p)); }

export interface SendRow {
  sendId: string;
  session: string;
  source: 'reserved' | 'unreserved';
  deliveryId?: string;
  /** `automated` (an automated prefix or a reserved send), `inbound` (a person's message, with its id), `other`. */
  kind: 'automated' | 'inbound' | 'other';
  messageId?: string;
  fromUserId?: number;
  /** The opening of the text, for the queued-message and owner-opened matches (never the whole text). */
  head: string;
  at: number;
}

const KEEP_MS = 7 * 24 * 3_600_000;
const MAX_ROWS = 20_000;

export class MomentumSendLog {
  private readonly file: string;
  constructor(stateDir: string, private readonly isProjectSession: (session: string) => boolean, private readonly now: () => number = Date.now) {
    const dir = path.join(stateDir, 'project-momentum', 'sends');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = path.join(dir, 'sends.jsonl');
  }

  /** The funnel observer: one row per whole send into a project session. Never throws. */
  observe = (e: LiteralSendEvent): void => {
    try {
      if (!this.isProjectSession(e.target)) return;
      const automated = e.tag.source === 'reserved' || isAutomatedText(e.text);
      const row: SendRow = {
        sendId: crypto.randomUUID(), session: e.target, source: e.tag.source, ...(e.tag.deliveryId ? { deliveryId: e.tag.deliveryId } : {}),
        kind: automated ? 'automated' : e.tag.kind === 'inbound' ? 'inbound' : 'other',
        ...(e.tag.messageId ? { messageId: e.tag.messageId } : {}), ...(typeof e.tag.fromUserId === 'number' ? { fromUserId: e.tag.fromUserId } : {}),
        head: e.text.slice(0, 200), at: e.at,
      };
      fs.appendFileSync(this.file, JSON.stringify(row) + '\n', { mode: 0o600 });
    } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.sendLog', primary: 'Log a send into a project session', fallback: 'Skip the row', reason: `append failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'The send log misses one send; double-send may undercount, and the transcript audit shows it as prefix-without-send.' });
    }
  };

  rows(session: string | null, sinceMs: number): SendRow[] {
    let text = '';
    try { text = fs.readFileSync(this.file, 'utf8'); } catch { return []; } // @silent-fallback-ok: no log yet is no sends
    const out: SendRow[] = [];
    for (const line of text.split('\n')) {
      if (!line) continue;
      try { const r = JSON.parse(line) as SendRow; if (r.at >= sinceMs && (session === null || r.session === session)) out.push(r); } catch { /* @silent-fallback-ok: a torn row is skipped */ }
    }
    return out;
  }

  /** Bounded retention: keep a week, at most MAX_ROWS rows. */
  compact(): void {
    try {
      const rows = this.rows(null, this.now() - KEEP_MS).slice(-MAX_ROWS);
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    } catch { /* @silent-fallback-ok: an uncompacted log only grows; rows still read */ }
  }
}

/** A turn boundary observed on this machine: a turn opened (`open`) or ended (`end`). */
export interface TurnBoundary { session: string; kind: 'open' | 'end'; at: number; turnId?: string }

export interface AttributionResult {
  /** Per turn (keyed by its opening time) the automated send ids attributed to it. */
  perTurn: Array<{ openedAt: number; sendIds: string[] }>;
  doubleSends: number;
  unattributed: string[];
}

/**
 * Attribute automated sends to turns (C22). A send belongs to the first turn that opened after it and before the next
 * turn end; a send matched to a `queued_command` record (`queuedMatch`) belongs to the turn running when it was queued.
 * A send with no later boundary, or one that falls into a capture gap, is unattributed.
 */
export function attributeSends(sends: ReadonlyArray<SendRow>, boundaries: ReadonlyArray<TurnBoundary>, queuedMatch: ReadonlyMap<string, number> = new Map(), captureGaps: ReadonlyArray<{ from: number; to: number }> = []): AttributionResult {
  const opens = boundaries.filter((b) => b.kind === 'open').map((b) => b.at).sort((a, b) => a - b);
  const ends = boundaries.filter((b) => b.kind === 'end').map((b) => b.at).sort((a, b) => a - b);
  const perTurn = new Map<number, string[]>();
  const unattributed: string[] = [];
  for (const s of sends) {
    if (s.kind !== 'automated' && s.kind !== 'other') continue;
    if (captureGaps.some((g) => s.at >= g.from && s.at <= g.to)) { unattributed.push(s.sendId); continue; }
    const queuedOpen = queuedMatch.get(s.sendId);
    let open: number | undefined;
    if (queuedOpen !== undefined) open = queuedOpen;
    else {
      open = opens.find((o) => o >= s.at);
      // The opened turn must precede the next turn end after the send (otherwise the send landed in no turn we saw).
      const nextEnd = ends.find((e) => e >= s.at);
      if (open !== undefined && nextEnd !== undefined && nextEnd < open) open = undefined;
    }
    if (open === undefined) { unattributed.push(s.sendId); continue; }
    const a = perTurn.get(open) ?? []; a.push(s.sendId); perTurn.set(open, a);
  }
  // Only automated sends count toward double-send; an `other` send sharing a turn with an automated one counts too
  // (Known gap 5: messages from other sessions are logged as unreserved, so double-send sees them).
  const automatedIds = new Set(sends.filter((s) => s.kind === 'automated').map((s) => s.sendId));
  let doubleSends = 0;
  const out: AttributionResult['perTurn'] = [];
  for (const [openedAt, ids] of [...perTurn].sort((a, b) => a[0] - b[0])) {
    out.push({ openedAt, sendIds: ids });
    if (ids.length >= 2 && ids.some((id) => automatedIds.has(id))) doubleSends++;
  }
  return { perTurn: out, doubleSends, unattributed };
}

/**
 * The transcript prefix audit: automated prefixes seen in user records (with their record times) that have no send row
 * for the session within `windowMs` before them. Returns how many are `prefix-without-send`.
 */
export function prefixWithoutSend(userRecords: ReadonlyArray<{ at: number; text: string }>, sends: ReadonlyArray<SendRow>, windowMs = 10 * 60_000): number {
  let n = 0;
  for (const u of userRecords) {
    if (!isAutomatedText(u.text)) continue;
    const matched = sends.some((s) => s.kind === 'automated' && s.at <= u.at && u.at - s.at <= windowMs);
    if (!matched) n++;
  }
  return n;
}
