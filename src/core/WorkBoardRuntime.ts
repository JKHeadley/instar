/**
 * WorkBoardRuntime — the one place the Work Board's parts are joined
 * (docs/specs/work-board-asks.md): the store's index and write rules (WorkBoardService), the
 * pickup controller, the card's conversation (create, server-written lines, removal), the
 * shared-ledger note per hand-over, the journal-growth signal, and the two multi-machine reads
 * (`behind`, "previous owner caught up").
 *
 * server.ts supplies a flat set of seams (no manager is imported here), so this module is
 * exercised whole in tests with fakes and wired once in production.
 */

import {
  WorkBoardService, resolveWorkBoardSettings, lineIdFor, transcriptLineFor, noteRefusalFor, JOURNAL_BUCKET_CAPACITY,
  type WorkBoardSettings, type CardView, type WorkPrincipal, type Refusal,
} from './WorkBoardService.js';
import { WorkBoardPickupController, type DeliverOutcome } from './WorkBoardPickupController.js';
import { DELIVERY_QUESTION, WorkBoardRequestGate, type RequestGateDeps } from './WorkBoardRequestGate.js';
import { WORK_CARD_RECORD_KIND, cardConversationKey, workCardRecordStoreSchema, isAgentInternalCard, type CardFold, type UnionEntry, type WorkRecordType, type Build } from './WorkCardStore.js';
import { isAppConversationKey, parseAppCanonicalKey } from './appConversationText.js';
import type { AppCreationContext } from './AppCreationContext.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import type { Session } from './types.js';
import { createHash } from 'node:crypto';

/**
 * Is the session of the conversation that recorded a card running? A Telegram topic by the topic its session carries, or
 * the topic its terminal is registered for; an app conversation by its alias; Slack cannot be told yet (null).
 */
export function isRecordingSessionLive(conversationKey: string, running: readonly Session[], find: {
  topicOf: (tmuxSession: string) => number | null | undefined;
  appSessionOf: (conversationKey: string) => string | null | undefined;
}): boolean | null {
  const name = recordingSessionName(conversationKey, running, find);
  return name === undefined ? null : name !== null;
}

/** The terminal name of that session; null when none runs here, undefined when it cannot be told. */
export function recordingSessionName(conversationKey: string, running: readonly Session[], find: Parameters<typeof isRecordingSessionLive>[2]): string | null | undefined {
  const topic = /^telegram:(-?\d+)$/.exec(conversationKey);
  if (topic) return running.find((s) => s.telegramTopicId === Number(topic[1]) || find.topicOf(s.tmuxSession) === Number(topic[1]))?.tmuxSession ?? null;
  if (conversationKey.startsWith('slack:')) return undefined;
  const name = find.appSessionOf(conversationKey);
  return name && running.some((s) => s.tmuxSession === name) ? name : null;
}

// App aliases belong to one machine. Ownership is recorded under the shared conversation key.
export function recordingOwnerKey(key: string): string | null {
  const topic = /^telegram:(-?\d+)$/.exec(key);
  if (topic) return topic[1];
  if (isAppConversationKey(key)) return `app:${key}`;
  return parseAppCanonicalKey(key) ? key : null;
}

// Only a quiet park supplies a thread. A report cannot wake a session that ended after lookup.
export function recordingLetterOptions(threadId?: string) {
  return threadId ? { threadId, report: true } : undefined;
}

const LETTER_DAY = 24 * 60 * 60_000;
type HoldLine = { card: CardFold; ending: number; day: number; delivered: boolean };

/** How long another machine's answer counts. Longer than the slowest tick, so an answer is there to be used by the next look. */
const PEER_ANSWER_MS = 10 * 60_000;

/**
 * The same look on the paired machine that owns the conversation. The tick does not wait for the network: the first look asks
 * and says 'asking', a later one reads the answer. A machine that does not answer is `null` (unknown), never "not running".
 */
export class RecordingSessionElsewhere {
  private readonly answers = new Map<string, { at: number; session: string | null | undefined; asking: boolean }>();
  constructor(private readonly sessionsOf: (machineId: string) => Promise<unknown>, private readonly now: () => number) {}
  look(conversationKey: string, machineId: string): { live: boolean | null | 'asking'; session?: string } {
    const key = `${machineId} ${conversationKey}`;
    const known = this.answers.get(key);
    if (known && (known.asking || this.now() - known.at <= PEER_ANSWER_MS)) {
      if (known.asking) return { live: 'asking' };
      return known.session === undefined ? { live: null } : known.session === null ? { live: false } : { live: true, session: known.session };
    }
    const entry = { at: this.now(), session: undefined as string | null | undefined, asking: true };
    this.answers.set(key, entry);
    void this.sessionsOf(machineId).then((rows) => {
      if (!Array.isArray(rows)) return;
      const row = (rows as Array<Record<string, unknown>>).find((s) => s.conversationRef === conversationKey || s.conversationRef === `app:${conversationKey}`);
      entry.session = typeof row?.tmuxSession === 'string' ? row.tmuxSession : null;
    }).catch(() => { /* @silent-fallback-ok: no answer stays unknown, which the look reports as null */ })
      .finally(() => { entry.asking = false; entry.at = this.now(); });
    return { live: 'asking' };
  }
}

const recordingConversation = (c: CardFold): string | null => (c.pickupHold?.kind === 'recording-session' ? c.pickupHold.conversationKey : null);

export interface WorkBoardConversationSeam {
  /** Create the card's conversation with a derived key (idempotent). */
  create: (cardId: string, conversationKey: string, title: string, creationContext?: AppCreationContext) => void;
  exists: (conversationKey: string) => boolean;
  /** Append one agent-role message carrying `systemSource: 'work-board'`; a repeat of the same id is a no-op. Throws on a credential hit. */
  appendSystemLine: (conversationKey: string, lineId: string, text: string) => void;
  /** Tombstone the conversation and purge its files. */
  remove: (conversationKey: string) => void;
  /** This machine serves the conversation (routing owner; the lease holder when there is no routing record). */
  serves: (conversationKey: string) => boolean;
  aliasFor: (conversationKey: string) => number | null;
  hasLiveSession: (conversationKey: string) => boolean;
  /** System-origin delivery through appInboundDispatch.detailed. */
  dispatchSystem: (input: { conversationKey: string; alias: number; title: string; text: string; messageId: string }) => Promise<DeliverOutcome>;
  /** Live-only injection of one line (never spawns). */
  injectLive: (alias: number, line: string) => boolean;
  attachment: (attachmentId: string) => { sha256: string; conversationKey: string; purged: boolean } | null;
  /** ISO time of the newest message by a person in the conversation, or null. */
  lastPersonMessageAt: (conversationKey: string) => string | null;
  // ── agent-work-cards-default §2/§3 (optional: absent ⇒ notes and holds are inert on this build of the wiring) ──
  /** The agent's progress note as an agent-role `work-board-note` event, emit reserved FIRST (appendWithEmit). */
  appendNoteEvent?: (conversationKey: string, eventId: string, text: string, writerBinding: string) => 'appended' | 'duplicate' | 'rate-limited' | 'not-accepted';
  /** One note event's words and time, or null when it has not replicated here yet. */
  noteEvent?: (conversationKey: string, eventId: string) => { text: string; at: string } | null;
  /** Every `work-board-note` event id on the conversation, oldest first (the drain's boot seed; bounded by the conversation's event count). */
  noteEventIds?: (conversationKey: string) => Array<{ eventId: string; at: string }>;
  /** Is the RECORDING conversation's session live (app, Telegram topic or Slack thread)? null = this wiring cannot tell (treated as live: no second worker is ever started on a guess). */
  recordingSessionLive?: (conversationKey: string) => boolean | null | 'asking';
  quietRouterReady?: () => boolean;
  supervisorConversation?: () => string | null;
  /** One private letter to that session, on whichever machine it runs; null when it could not be sent. */
  letterToRecordingSession?: (conversationKey: string, subject: string, text: string, threadId?: string) => Promise<string | null>;
  /** Has the session got the letter? 'waiting' = still on its way, 'lost' = it will not arrive. */
  letterState?: (messageId: string) => Promise<'told' | 'waiting' | 'lost'>;
}

/** Locally held immutable card evidence; a proposal source, never placement authority. */
export interface WorkBoardCreationEvidence {
  conversationKey: string;
  cardId: string;
  creationContext: AppCreationContext;
  conflict: boolean;
}

export interface WorkBoardCreationEvidenceSnapshot {
  version: number;
  complete: boolean;
  items: ReadonlyArray<WorkBoardCreationEvidence>;
}

export interface WorkBoardRuntimeSeams {
  machineId: string;
  enabled: () => boolean;
  rawSettings: () => unknown;
  saveSettings: (patch: Record<string, unknown>) => boolean;
  emit: (recordKey: string, build: Build) => { outcome: string; seq?: number; hlc?: HlcTimestamp };
  awaitDurable: (seq: number) => Promise<void>;
  loadUnion: () => UnionEntry[];
  /** Total bytes of the work-card kind on disk (live + archives), for the 64 MB signal. */
  journalBytes: () => number;
  conversation: WorkBoardConversationSeam;
  relayReady: () => boolean;
  capacityProbe: () => { ok: true } | { ok: false; reason: string; retryAt?: number };
  ownerPersonKey: () => string | null;
  displayName: (personKey: string) => string;
  timezone: () => string | undefined;
  detectCredential: (text: string) => string | null;
  /** Best-effort shared-ledger note (id only, never the title). */
  ledgerNote: (cardId: string, causeId: string) => void;
  degradation: (event: string, detail: Record<string, unknown>) => void;
  leaseHolder: () => string | null;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

interface Exchange { at: number; advertSeq: number | null; advertIncarnation: string | null; heldSeq: number | null; heldIncarnation: string | null }

const JOURNAL_SIGNAL_BYTES = 64 * 1024 * 1024;
const SYNC_INTERVAL_MS = 60_000;

export class WorkBoardRuntime {
  readonly svc: WorkBoardService;
  readonly controller: WorkBoardPickupController;
  /** agent-work-cards-default §3: the request-to-card gate; null until the server attaches the commitments seams. */
  gate: WorkBoardRequestGate | null = null;
  private readonly exchanges = new Map<string, Exchange>();
  private lastOtherHolder: string | null = null;
  private quietHolderSince: number;
  private selfWasHolder = false;
  private journalSignalled = false;
  private started = false;
  private readonly now: () => number;
  /** §2 "Note rate and the drain set": pending note event ids per card conversation, reconciled by event id against the pointers. */
  private readonly pendingNotes = new Map<string, Map<string, string>>();
  private notesSeeded = false;
  private readonly bootMs: number;
  private readonly creationEvidence = new Map<string, WorkBoardCreationEvidence>();
  private creationEvidenceVersion = 0;
  private creationEvidenceReady = false;
  private creationEvidenceItems: ReadonlyArray<WorkBoardCreationEvidence> = Object.freeze([]);
  readonly holderStats = { sweeps: 0, cardsSwept: 0, notesDrained: 0, notesCoalesced: 0, holdsLifted: 0, quietRepickups: 0, holdReminders: 0, lastPassAt: null as number | null, lastSweep: null as Record<string, unknown> | null };

  constructor(private readonly seams: WorkBoardRuntimeSeams) {
    this.now = seams.now ?? Date.now;
    this.bootMs = this.now();
    this.quietHolderSince = this.bootMs;
    const settings = (): WorkBoardSettings => resolveWorkBoardSettings(seams.rawSettings());
    this.svc = new WorkBoardService({
      machineId: seams.machineId,
      emit: seams.emit,
      awaitDurable: seams.awaitDurable,
      loadUnion: seams.loadUnion,
      now: this.now,
      settings,
      ownerPersonKey: seams.ownerPersonKey,
      detectCredential: seams.detectCredential,
      dayOf: (ms) => this.dayOf(ms),
      promiseDay: (card) => this.promiseStatus()?.(card).day ?? 0,
      displayName: seams.displayName,
      onLocalWrite: (cardId, type, data) => this.afterWrite(cardId, type, data, true),
      log: seams.log,
    });
    this.svc.attachmentResolver = (conversationKey, attachmentId) => {
      const a = seams.conversation.attachment(attachmentId);
      return a && !a.purged && a.conversationKey === conversationKey ? { sha256: a.sha256 } : null;
    };
    this.controller = new WorkBoardPickupController({
      svc: this.svc, machineId: seams.machineId, settings: () => settings().pickup, now: this.now, enabled: seams.enabled,
      ownsConversation: (ck) => seams.conversation.serves(ck),
      relayReady: seams.relayReady,
      admits: (ck) => seams.conversation.serves(ck),
      hasLiveSession: (ck) => seams.conversation.hasLiveSession(ck),
      capacityProbe: seams.capacityProbe,
      awaitDurable: seams.awaitDurable,
      appendLine: async (ck, id, text) => { this.appendLine(ck, id, text); },
      deliver: async (ck, brief, title) => {
        // The conversation may not be bound here yet (created on a standby): create is idempotent.
        const cardId = this.svc.cardIdForConversation(ck);
        if (cardId) this.ensureConversation(cardId, true);
        const alias = seams.conversation.aliasFor(ck);
        if (alias === null) return { outcome: 'refused', reason: 'the card\'s chat is not open on this machine yet' };
        return seams.conversation.dispatchSystem({ conversationKey: ck, alias, title, text: brief, messageId: `wb-brief-${this.now()}` });
      },
      injectStop: async (ck, brief, tagTitle) => {
        const alias = seams.conversation.aliasFor(ck);
        if (alias === null) return false;
        return seams.conversation.injectLive(alias, `[app:${alias} "${tagTitle.replace(/["\n\r]/g, ' ').slice(0, 80)}" system:work-board] ${brief}`);
      },
      ledgerNote: seams.ledgerNote,
      degradation: seams.degradation,
      previousOwnerCaughtUp: (ck, since) => this.previousOwnerCaughtUp(ck, since),
      name: seams.displayName, when: (iso) => this.when(iso),
      hasQuietDestination: (view) => this.hasQuietDestination(view),
      remindOneQuietPark: (ids) => { void this.remindOneQuietPark(ids); },
      beforeTick: () => { this.holderPass(); this.reviewQuietWaits(); },
      log: seams.log,
    });
  }

  // ── agent-work-cards-default: the gate, notes and the holder's pass ────────

  // Nested board reads and the holder pass walk many cards synchronously. Drop the
  // shared index at the microtask boundary so later requests see new commitments.
  private promiseLook?: ReturnType<WorkBoardRequestGate['holdStatus']>;
  private promiseStatus() {
    if (!this.promiseLook && this.gate) {
      this.promiseLook = this.gate.holdStatus();
      queueMicrotask(() => { this.promiseLook = undefined; });
    }
    return this.promiseLook;
  }

  /** The server attaches the commitments and adapter seams once they exist; the gate then runs on every recorded request. */
  attachRequestGate(deps: Omit<RequestGateDeps, 'svc' | 'machineId' | 'now' | 'settings' | 'ownerPersonKey' | 'detectCredential' | 'writeNote' | 'caughtUpWithAllPeers'>): WorkBoardRequestGate {
    this.gate = new WorkBoardRequestGate({
      ...deps,
      svc: this.svc, machineId: this.seams.machineId, now: this.now, settings: () => this.settings(),
      ownerPersonKey: this.seams.ownerPersonKey, detectCredential: this.seams.detectCredential,
      writeNote: (cardId, text, writerBinding) => this.writeNote({ kind: 'agent', server: true }, cardId, text, writerBinding),
      caughtUpWithAllPeers: () => this.caughtUpWithAllPeers(this.bootMs),
      log: deps.log ?? this.seams.log,
    });
    return this.gate;
  }

  /**
   * §2: the agent's progress note. The conversation event lands FIRST (emit reserved, then the durable append), on the
   * card's conversation, agent role, `systemSource: 'work-board-note'`, the writer's binding recorded. The holder writes
   * the `note` pointer record from the pending set on its tick. A refused emit writes nothing and says so.
   */
  writeNote(p: WorkPrincipal, cardId: string, text: unknown, writerBinding: string): { ok: true; eventId: string; conversationKey: string } | Refusal {
    const r = noteRefusalFor(this.svc, p, cardId); if (r) return r;
    const t = this.svc.checkNoteText(text); if (!t.ok) return t;
    const v = this.svc.view(cardId)!;
    if (!this.seams.conversation.appendNoteEvent) return { ok: false, status: 503, error: 'notes-unavailable', detail: { message: 'Progress notes are not wired on this machine yet.' } };
    this.ensureConversation(cardId, true);
    const eventId = `wbn-${createHash('sha256').update(`${cardId}:${this.seams.machineId}:${this.now()}:${t.text}`).digest('hex').slice(0, 24)}`;
    const out = this.seams.conversation.appendNoteEvent(v.card.conversationKey, eventId, t.text, writerBinding.slice(0, 200));
    if (out === 'rate-limited') return { ok: false, status: 503, error: 'rate-limited', detail: { retryable: true, message: 'The replicated journal refused the note just now (rate cap). Nothing was written; write it again in a moment.' } };
    if (out === 'not-accepted') return { ok: false, status: 503, error: 'store-unavailable', detail: { retryable: true, message: 'The note could not be reserved for replication, so nothing was written. Try again.' } };
    this.notePending(v.card.conversationKey, eventId, new Date(this.now()).toISOString());
    return { ok: true, eventId, conversationKey: v.card.conversationKey };
  }

  /** The store's append listener feeds this live (local and replicated events alike), filtered on `systemSource`. */
  onNoteEvent(conversationKey: string, eventId: string, at: string): void { this.notePending(conversationKey, eventId, at); }

  private notePending(conversationKey: string, eventId: string, at: string): void {
    const cardId = this.svc.cardIdForConversation(conversationKey); if (!cardId) return;
    if (this.svc.notedEventIds(cardId).has(eventId)) return;
    const m = this.pendingNotes.get(conversationKey) ?? new Map<string, string>();
    m.set(eventId, at);
    this.pendingNotes.set(conversationKey, m);
  }

  /** The card's last note: its words when the event is here, `pending` when the pointer names an event not yet replicated. */
  lastNote(cardId: string): { text: string; at: string; eventId: string } | { pending: true; eventId: string } | null {
    const v = this.svc.view(cardId); if (!v) return null;
    const last = v.card.notes.length ? v.card.notes[v.card.notes.length - 1] : null;
    let eventId = last ? last.eventIds[last.eventIds.length - 1] : null;
    // A note written but not yet pointed at is still the newest note.
    const pend = this.pendingNotes.get(v.card.conversationKey);
    if (pend && pend.size) { let newest: [string, string] | null = null; for (const e of pend) if (!newest || e[1] > newest[1]) newest = e; if (newest && (!last || newest[1] >= last.at)) eventId = newest[0]; }
    if (!eventId) return null;
    const ev = this.seams.conversation.noteEvent?.(v.card.conversationKey, eventId) ?? null;
    if (!ev) return { pending: true, eventId };
    const text = ev.text.startsWith('Work board: the agent noted: ') ? ev.text.slice('Work board: the agent noted: '.length) : ev.text;
    return { text, at: ev.at, eventId };
  }

  pendingNoteCount(): number { let n = 0; for (const m of this.pendingNotes.values()) n += m.size; return n; }

  /** Boot or takeover: one bounded scan per card conversation seeds the pending set by event id (never by time). */
  private seedPendingNotes(): void {
    if (this.notesSeeded || !this.seams.conversation.noteEventIds) return;
    this.notesSeeded = true;
    for (const id of this.svc.cardIds()) {
      const v = this.svc.view(id); if (!v || !v.card.created || v.card.redacted) continue;
      let ids: Array<{ eventId: string; at: string }> = [];
      try { ids = this.seams.conversation.noteEventIds(v.card.conversationKey); } catch { continue; /* @silent-fallback-ok: an unreadable conversation is seeded on the next takeover; live events still arrive through the listener */ }
      const noted = this.svc.notedEventIds(id);
      for (const e of ids) if (!noted.has(e.eventId)) this.notePending(v.card.conversationKey, e.eventId, e.at);
    }
  }

  /**
   * The lease holder's pass (§3 "Where and when it runs"; §2 "Note rate and the drain set"; §3 "Pickup hold" and
   * "Quiet"): runs at the start of every pickup tick, only on the holder, each step paced to the shared journal bucket.
   */
  holderPass(): void {
    if (!this.seams.enabled() || !this.holdsLease()) return;
    this.holderStats.lastPassAt = this.now();
    const s = this.settings();
    let budget = JOURNAL_BUCKET_CAPACITY;
    // 1. the request-card sweep
    if (this.gate) {
      try {
        const r = this.gate.sweep();
        this.holderStats.sweeps++; this.holderStats.cardsSwept += r.written + r.linked; this.holderStats.lastSweep = r;
        budget -= r.written + r.linked + r.archived;
      } catch (err) { /* @silent-fallback-ok: logged; the sweep runs again on the next tick and the commitments stay cardPending until it lands */ this.seams.log?.('work-board-sweep-failed', { error: (err as Error)?.message }); }
    }
    // 2. the note drain
    this.seedPendingNotes();
    budget -= this.drainNotes(Math.min(s.noteDrainPerTick, Math.max(0, budget)));
    // 3. one hold lift, then one quiet re-pickup, each only while no work pickup is pending or in a capacity wait
    if (budget > 0 && !this.workPickupPending()) { budget -= this.liftOneHold(budget); }
    if (budget > 0 && !this.workPickupPending()) { if (this.repickupOneQuiet()) budget--; }
  }

  // Only a Telegram or app project's session can be told here; for any other a supervisor stands in.
  private canTellOwnSession(projectKey: string | null | undefined): boolean {
    return /^(telegram|app):/.test(projectKey ?? '');
  }

  private sendingQuiet = false;
  // Per park, remember a refusal time or a startup decision. Never retain the title.
  private readonly quietWaits = new Map<string, number | { cardId: string; shown: boolean }>();

  private hasQuietDestination(view: CardView): boolean {
    const route = this.quietRoute(view);
    if (route === 'wait' && view.quietParkId) {
      this.quietWaits.set(view.quietParkId, { cardId: view.card.cardId, shown: false });
    }
    return route !== 'chat';
  }

  private quietRoute({ card, quietParkId }: CardView): 'wait' | 'chat' | 'letter' {
    const c = this.seams.conversation;
    if (!this.settings().quietParkLetters || !c.recordingSessionLive || !c.letterToRecordingSession) return 'chat';
    if (c.quietRouterReady?.() === false) {
      // The supervisor lookup also depends on the router.
      return quietParkId && this.now() - this.bootMs < PEER_ANSWER_MS ? 'wait' : 'chat';
    }
    return this.canTellOwnSession(card.projectKey) || c.supervisorConversation?.() ? 'letter' : 'chat';
  }

  private reviewQuietWaits(): void {
    for (const [parkId, wait] of this.quietWaits) {
      if (typeof wait === 'number') {
        if (this.now() - wait >= 15 * 60_000) this.quietWaits.delete(parkId);
        continue;
      }
      const view = this.svc.view(wait.cardId);
      if (!view || view.quietParkId !== parkId || !view.card.workable || view.card.redacted || view.card.unknown.length) {
        this.quietWaits.delete(parkId);
        continue;
      }
      if (wait.shown) continue;
      if (!this.seams.conversation.serves(view.card.conversationKey) ||
          this.svc.recordsOf(wait.cardId).some(({ d }) => d.recordType === 'quiet-repickup' && d.hold === true && d.for === parkId)) {
        this.quietWaits.delete(parkId);
        continue;
      }
      const route = this.quietRoute(view);
      if (route === 'wait') continue;
      if (route === 'letter') {
        this.quietWaits.delete(parkId);
      } else if (view.quietChatLine) {
        this.appendLine(view.card.conversationKey, lineIdFor(parkId), view.quietChatLine);
        wait.shown = true;
      }
    }
  }

  private async remindOneQuietPark(ids: ReadonlySet<string>): Promise<void> {
    if (this.sendingQuiet) return;
    this.sendingQuiet = true;
    try {
      for (const cardId of ids) {
        let accepted = false;
        try {
          if (!this.seams.enabled() || !this.holdsLease()) return;
          const settings = this.settings();
          const { recordingSessionLive, supervisorConversation, letterToRecordingSession, quietRouterReady } = this.seams.conversation;
          if (!settings.quietParkLetters || !recordingSessionLive || !letterToRecordingSession || quietRouterReady?.() === false) return;
          const view = this.svc.view(cardId);
          if (!view) continue;
          const { card, quietParkId } = view;
          if (!quietParkId || this.quietWaits.has(quietParkId)) continue;
          const { newestAgentRecordId } = card;
          if (!newestAgentRecordId || !card.workable || card.pickupHeld || card.redacted || card.unknown.length) continue;
          const today = this.dayOf(this.now()).day;
          // A later park on the same day waits until tomorrow, and only while it still stands.
          if (this.svc.recordsOf(cardId).some(({ d }) => d.recordType === 'quiet-repickup' && d.hold === true &&
              (d.for === quietParkId || this.dayOf(Date.parse(String(d.at))).day === today))) continue;

          if (this.now() - this.quietHolderSince < settings.pickup.ownerCatchUpSeconds * 1000 &&
              !this.previousOwnerCaughtUp(card.conversationKey, this.quietHolderSince)) continue;
          const project = card.projectKey;
          let key = project?.startsWith('app:') ? parseAppCanonicalKey(project) : project;
          const live = key && this.canTellOwnSession(project) ? recordingSessionLive(key) : false;
          if (live === 'asking') continue;
          if (live !== true) {
            key = supervisorConversation?.() ?? null;
            if (!key || recordingSessionLive(key) !== true) continue;
          }
          if (!key) continue;
          const title = card.title.replace(/[\r\n\t]+/g, ' ').trim();
          const words = [
            'The card "' + title + '" (' + cardId + ') has gone quiet.',
            'Last progress was on ' + this.dayOf(card.newestAgentRecordAt).day + '.',
            'Write progress and the next update date, record the result with proof, or close the card. Do not message the requester because of this letter, unless a promise to them will not hold.',
          ].join(' ');
          const thread = 'quiet-card-' + createHash('sha256').update(quietParkId).digest('hex');
          const sent = await letterToRecordingSession(key, 'A work card needs an update', words, thread)
            .catch(() => null); // @silent-fallback-ok: logged as refused below, tried again after 15 minutes
          if (!sent) {
            this.quietWaits.set(quietParkId, this.now());
            this.seams.log?.('work-board-quiet-letter-refused', { cardId });
            continue;
          }
          accepted = true;
          const receipt = this.svc.writeHolder('quiet-repickup', cardId,
            { newestAgentRecordId, hold: true, for: quietParkId }, { reminderKey: quietParkId });
          if (!receipt.ok) this.seams.log?.('work-board-quiet-receipt-failed', { cardId });
        } catch { // @silent-fallback-ok: retry the outstanding park on the next pickup tick
          this.seams.log?.('work-board-quiet-letter-failed', { cardId });
        }
        if (accepted) return;
      }
    } finally {
      this.sendingQuiet = false;
    }
  }

  private workPickupPending(): boolean {
    for (const id of this.svc.cardIds()) {
      const v = this.svc.view(id); if (!v) continue;
      if (v.pickups.some((p) => p.status === 'pending' && p.cause.kind === 'work')) return true;
    }
    return false;
  }

  /** At most `max` pointer records, oldest events first; above the daily ceiling, one coalesced pointer per interval. */
  private drainNotes(max: number): number {
    let written = 0;
    const s = this.settings();
    const todayDay = this.dayOf(this.now()).day;
    for (const [conversationKey, pend] of this.pendingNotes) {
      if (written >= max) break;
      if (!pend.size) { this.pendingNotes.delete(conversationKey); continue; }
      const cardId = this.svc.cardIdForConversation(conversationKey); if (!cardId) { this.pendingNotes.delete(conversationKey); continue; }
      const noted = this.svc.notedEventIds(cardId);
      for (const e of [...pend.keys()]) if (noted.has(e)) pend.delete(e);
      const events = [...pend.entries()].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1));
      if (!events.length) continue;
      const today = this.svc.notePointersOn(cardId, todayDay);
      if (today >= s.maxNotesPerCardPerDay) {
        // Coalesce: one pointer per `noteCoalesceMinutes` carrying that interval's events, the newest interval only when it has settled.
        const v = this.svc.view(cardId)!;
        const lastAt = v.card.notes.length ? Date.parse(v.card.notes[v.card.notes.length - 1].at) : 0;
        if (this.now() - lastAt < s.noteCoalesceMinutes * 60_000) continue;
        const r = this.svc.notePointer(cardId, events.map((x) => x[0]));
        if (r.ok) { for (const [e] of events) pend.delete(e); written++; this.holderStats.notesCoalesced++; }
        else if (r.error === 'store-unavailable') return written; // rate-capped: the events stay pending for the next tick
        continue;
      }
      for (const [eventId] of events) {
        if (written >= max) break;
        const r = this.svc.notePointer(cardId, [eventId]);
        if (!r.ok) { if (r.error === 'store-unavailable') return written; pend.delete(eventId); continue; }
        pend.delete(eventId); written++; this.holderStats.notesDrained++;
        if (this.svc.notePointersOn(cardId, todayDay) >= s.maxNotesPerCardPerDay) break;
      }
    }
    return written;
  }

  /**
   * §3 "Pickup hold": the oldest held card whose hold should lift — a person's or the system's cause with no live
   * recording session, or no agent record for `quietAfterHours` (the quiet lift) — gets ONE `hold-lifted` record.
   * A session that still runs is asked first: one reminder that names the card, and after a second quiet time a letter
   * that its hold ends. The hold ends only once that letter has arrived, so two sessions never answer the same person.
   */
  private liftOneHold(budget: number): number {
    const quietMs = this.settings().quietAfterHours * 3_600_000;
    const status = this.promiseStatus();
    const held: Array<{ id: string; at: string; reason: 'quiet' | 'person-cause' }> = [];
    const groups = new Map<string, HoldLine[]>();
    const recent = new Set<string>();
    for (const id of this.svc.cardIds()) {
      const c = this.svc.view(id)?.card;
      if (!c) continue;
      const recording = recordingConversation(c);
      if (recording && c.holdReminders.some(h => this.now() - Date.parse(h.at) < LETTER_DAY)) recent.add(recording);
      if (!c.created || !c.pickupHeld || c.redacted || c.archives.length || c.done) continue;
      if (!this.seams.conversation.serves(c.conversationKey)) continue;
      const live = recording ? (this.seams.conversation.recordingSessionLive?.(recording) ?? null) : false;
      const quiet = this.now() - c.newestAgentRecordAt > quietMs;
      // A person's cause (an approve or an answer after creation) lifts the hold only when no live session can take it.
      const personCause = c.taps.some((t) => t.by.kind === 'person' && (t.action === 'approve' || t.action === 'answer' || t.action === 'retry') && Date.parse(t.at) >= Date.parse(c.createdAt ?? ''));
      if (personCause && live === false) { held.push({ id, at: c.createdAt ?? '', reason: 'person-cause' }); continue; }
      if (!quiet || live === 'asking') continue;
      const { day, delivered } = status?.(c) ?? { day: 0, delivered: false };
      if (day > this.now()) continue;
      if (live !== true) { held.push({ id, at: c.createdAt ?? '', reason: 'quiet' }); continue; }
      if (!recording || this.holdWaitsForPerson(c)) continue;
      const reminder = [...c.holdReminders].reverse().find(h => h.newestAgentRecordId === c.newestAgentRecordId && Date.parse(h.at) >= day);
      if (reminder && this.now() - Date.parse(reminder.at) <= quietMs) continue;
      if (!groups.has(recording)) groups.set(recording, []);
      groups.get(recording)!.push({ card: c, ending: reminder ? Date.parse(reminder.at) : 0, day, delivered });
    }
    let used = 0;
    if (held.length) {
      held.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
      const pick = held[0];
      const r = this.svc.liftHold(pick.id, pick.reason);
      if (r.ok) { used++; this.holderStats.holdsLifted++; this.seams.log?.('work-board-hold-lifted', { cardId: pick.id, reason: pick.reason }); }
    }
    for (const [key, lines] of groups) {
      if (used >= budget) break;
      used += this.holdLetter(key, lines, recent.has(key), budget - used);
    }
    return used;
  }

  private holdWaitsForPerson(c: CardFold): boolean {
    return (!!c.openQuestion && typeof c.openQuestion.principal === 'object') || (c.approvalRequired && !c.approvalValid);
  }

  // Keep each receipt bound to exactly the revisions named in its letter.
  private readonly lastLetters = new Map<string, { at: number; ending: Array<{ cardId: string; newestAgentRecordId: string | null; remindedAt: number }>; letter?: string; busy?: boolean }>();

  private holdLetter(key: string, lines: HoldLine[], recent: boolean, budget: number): number {
    const { letterToRecordingSession, letterState } = this.seams.conversation;
    if (!letterToRecordingSession || !letterState) return 0;
    let step = this.lastLetters.get(key);
    if (step?.busy) return 0;
    if (step?.letter && !step.ending.some(p => lines.some(l => l.ending === p.remindedAt && l.card.cardId === p.cardId &&
        l.card.newestAgentRecordId === p.newestAgentRecordId))) step.letter = undefined;
    const body: string[] = [];
    let used = 0;
    if (!step?.letter) {
      if (recent || (step && this.now() - step.at < LETTER_DAY)) return 0;
      step = { at: this.now(), ending: [] };
      for (const { card, ending, day, delivered } of lines) {
        if (used >= budget) break;
        if (ending) step.ending.push({ remindedAt: ending, cardId: card.cardId, newestAgentRecordId: card.newestAgentRecordId });
        else {
          const r = this.svc.remindHold(card.cardId, day);
          if (!r.ok || r.duplicate) continue;
          this.holderStats.holdReminders++;
          this.seams.log?.('work-board-hold-reminder', { cardId: card.cardId });
        }
        used++;
        const action = ending ? 'Your hold ends. Stop work and do not answer the person. Write any result, and where an unfinished part lies, on the card.'
          : delivered ? DELIVERY_QUESTION : 'Write progress and the next date, or the result with proof. Without an update the hold ends after another quiet period.';
        body.push(`"${card.title.replace(/[\r\n]+/g, ' ')}" (${card.cardId}) — ${action}`);
      }
      if (!body.length) return 0;
      this.lastLetters.set(key, step);
    }
    const batch = step;
    batch.busy = true;
    void (async () => {
      if (!batch.letter) {
        const id = await letterToRecordingSession(key, 'Cards you hold. Send the person nothing because of this letter.', body.join('\n'));
        if (!id || !batch.ending.length) return;
        batch.letter = id;
      }
      const state = await letterState(batch.letter);
      if (state === 'waiting') return;
      if (state === 'lost') { batch.letter = undefined; return; }
      const status = this.gate?.holdStatus();
      for (const prior of batch.ending) {
        const id = prior.cardId;
        const now = this.svc.view(id)?.card;
        if (!now?.pickupHeld || now.newestAgentRecordId !== prior.newestAgentRecordId || now.done || now.redacted ||
            now.archives.length || !this.holdsLease() || !this.seams.conversation.serves(now.conversationKey) ||
            this.holdWaitsForPerson(now) || (status?.(now).day ?? 0) > prior.remindedAt) continue;
        const r = this.svc.liftHold(id, 'quiet');
        if (r.ok) { this.holderStats.holdsLifted++; this.seams.log?.('work-board-hold-lifted', { cardId: id, reason: 'quiet' }); }
      }
      batch.letter = undefined;
    })().catch((err: unknown) => { this.seams.log?.('work-board-hold-letter-failed', { error: (err as Error)?.message }); })
      .finally(() => { batch.busy = false; });
    return used;
  }

  /**
   * §3 "Quiet, with one self-heal first": the oldest workable, unheld, agent-carried card with no agent record for
   * `quietAfterHours` and no pending pickup gets ONE `quiet-repickup` record (idempotent on the newest agent record).
   */
  private repickupOneQuiet(): boolean {
    const s = this.settings();
    const quietMs = s.quietAfterHours * 3_600_000;
    const now = this.now();
    const due: Array<{ id: string; at: number }> = [];
    for (const id of this.svc.cardIds()) {
      const v = this.svc.view(id); if (!v) continue;
      const c = v.card;
      if (!c.workable || c.pickupHeld || c.carrier !== 'agent' || !c.newestAgentRecordId) continue;
      if (!this.seams.conversation.serves(c.conversationKey)) continue;
      if (v.pickups.some((p) => p.status === 'pending' || p.status === 'parked')) continue; // a park (the quiet row) or a wait stands
      if (c.quietRepickups.some((q) => q.newestAgentRecordId === c.newestAgentRecordId)) continue; // one per quiet period
      if (now - c.newestAgentRecordAt <= quietMs || v.promiseAhead) continue;
      due.push({ id, at: c.newestAgentRecordAt });
    }
    if (!due.length) return false;
    due.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    const r = this.svc.quietRepickup(due[0].id);
    if (r.ok && !r.duplicate) { this.holderStats.quietRepickups++; this.seams.log?.('work-board-quiet-repickup', { cardId: due[0].id }); }
    return r.ok && !r.duplicate;
  }

  /** The holder has completed an exchange with every peer it knows since `sinceMs` (§3 "The first run", §5 "one offer"). */
  caughtUpWithAllPeers(sinceMs: number): boolean {
    if (!this.exchanges.size) return this.holdsLease();
    for (const [peer] of this.exchanges) if (!this.caughtUpWith(peer, sinceMs)) return false;
    return true;
  }

  settings(): WorkBoardSettings { return resolveWorkBoardSettings(this.seams.rawSettings()); }
  saveSettingsPatch(patch: Record<string, unknown>): boolean { return this.seams.saveSettings(patch); }
  /** True when this machine holds the lease (or no other holder is known). */
  holdsLease(): boolean { const h = this.seams.leaseHolder(); return h === null || h === this.seams.machineId; }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.creationEvidenceReady = false;
    this.svc.rebuild();
    this.creationEvidence.clear();
    this.bumpCreationEvidence();
    for (const cardId of this.svc.cardIds()) this.refreshCreationEvidence(cardId);
    this.creationEvidenceReady = true;
    // Boot is not an ownership change: start from the holder as it is now, so a plain restart never
    // spends a failure park's one automatic re-try.
    const holder = this.seams.leaseHolder();
    this.selfWasHolder = holder === this.seams.machineId;
    if (holder && !this.selfWasHolder) this.lastOtherHolder = holder;
    this.ensureConversations();
    this.checkJournalGrowth();
    this.controller.start(this.settings().pickup.tickSeconds);
  }

  stop(): void { this.controller.stop(); this.started = false; }

  /** Committed entries from the journal (own) or the sync applier (a peer's). */
  onCommitted(entries: Array<{ data: unknown; machine?: string }>, fromPeer: string | null): void {
    if (!this.started) return;
    // Switched off live: the records still land in the index (they are data, and re-enabling must
    // show them), but nothing is created, noted or handed over.
    if (!this.seams.enabled()) {
      const changed = this.svc.apply(entries.map((e) => { const d = e.data as Record<string, unknown>; return { data: d, origin: String(d.origin ?? fromPeer ?? this.seams.machineId) }; }));
      for (const id of changed) this.refreshCreationEvidence(id);
      return;
    }
    const union: UnionEntry[] = entries.map((e) => {
      const d = e.data as Record<string, unknown>;
      return { data: d, origin: String(d.origin ?? fromPeer ?? this.seams.machineId) };
    });
    const before = new Set(this.svc.cardIds());
    const changed = this.svc.apply(union);
    if (!changed.length) return;
    for (const id of changed) this.refreshCreationEvidence(id);
    for (const u of union) {
      const d = u.data;
      if (fromPeer && typeof d.cardId === 'string' && typeof d.recordType === 'string') this.afterWrite(d.cardId, d.recordType as WorkRecordType, d, false);
    }
    // A card created on another machine gets its conversation here too (the key is derived, so this is a no-op when present).
    for (const id of changed) if (!before.has(id)) this.ensureConversation(id);
    this.checkJournalGrowth();
    this.controller.poke();
  }

  /** Told of every tap that lands here, from this machine or a peer (the Chief of Staff acts on the answers to its own cards). */
  onTap: ((cardId: string) => void) | null = null;

  /** After any record lands (local write, or a peer's record applied live). */
  private afterWrite(cardId: string, type: WorkRecordType, data: Record<string, unknown>, local: boolean): void {
    if (type === 'created' || type === 'tap') this.refreshCreationEvidence(cardId);
    // A real person-facing transition must be readable even when this began as private agent work.
    const view = this.svc.view(cardId);
    if (view && !isAgentInternalCard(view.card)) this.ensureConversation(cardId);
    if (type === 'dispatched' && (data.outcome === 'injected' || data.outcome === 'spawned')) {
      // Every machine writes its own note from the same replicated record (§6 "Other sessions can see it").
      if (!local) { try { this.seams.ledgerNote(cardId, String(data.for)); } catch { /* @silent-fallback-ok: best-effort note; the pickup is unaffected */ } }
    }
    if (type === 'tap') this.onTap?.(cardId);
    if (type === 'policy' || !local) this.controller.poke();
  }

  /** A policy change that makes a waiting card workable leaves one line on each such card (§2). */
  async notePolicyChange(recordData: Record<string, unknown>, cardIdsNowWorkable: string[]): Promise<void> {
    const line = transcriptLineFor('policy', recordData, { name: this.seams.displayName, when: (iso) => this.when(iso) });
    if (!line) return;
    for (const id of cardIdsNowWorkable) {
      const v = this.svc.view(id); if (!v) continue;
      this.appendLine(v.card.conversationKey, lineIdFor(`${String(recordData.recordKey)}:${id}`), line);
    }
  }

  appendLine(conversationKey: string, lineId: string, text: string): void {
    // §2: the line passes the same credential guard the session-reply route runs before it is appended.
    if (this.seams.detectCredential(text)) { this.seams.log?.('work-board-line-credential-refused', { lineId }); return; }
    if (!this.seams.conversation.exists(conversationKey)) return;
    this.seams.conversation.appendSystemLine(conversationKey, lineId, text);
  }

  /** Resolve once the work-card journal has made `seq` durable (the Chief of Staff question action acknowledges only then). */
  awaitDurable(seq: number): Promise<void> { return this.seams.awaitDurable(seq); }

  ensureConversation(cardId: string, forExecution = false): void {
    const v = this.svc.view(cardId);
    if (!v || !v.card.created || v.card.redacted) return;
    this.refreshCreationEvidence(cardId);
    // Internal cards are not empty owner chats. Actual dispatch or progress may open worker history later.
    if (isAgentInternalCard(v.card) && !forExecution) return;
    if (this.seams.conversation.exists(v.card.conversationKey)) return;
    const evidence = this.creationEvidence.get(v.card.conversationKey);
    try { this.seams.conversation.create(cardId, v.card.conversationKey, v.card.title, evidence?.creationContext); }
    catch (err) { /* @silent-fallback-ok: logged; the card shows "waiting for the chat" and the next write or boot creates it (the key is derived) */ this.seams.log?.('work-board-conversation-create-failed', { cardId, error: (err as Error)?.message }); }
  }

  /** Exact card-derived identity lookup. Reads do not create chats, scan journals or repair state. */
  creationEvidenceForConversation(conversationKey: string): WorkBoardCreationEvidence | null {
    const key = conversationKey.startsWith('app:') ? conversationKey.slice(4) : conversationKey;
    return this.creationEvidence.get(key) ?? null;
  }

  creationEvidenceGeneration(): number { return this.creationEvidenceVersion; }

  creationEvidenceSnapshot(): WorkBoardCreationEvidenceSnapshot {
    return { version: this.creationEvidenceVersion, complete: this.started && this.seams.enabled() && this.creationEvidenceReady, items: this.creationEvidenceItems };
  }

  /** Called only by existing boot/write paths; the immutable created record, not the edited fold. */
  private refreshCreationEvidence(cardId: string): void {
    const key = cardConversationKey(cardId);
    const view = this.svc.view(cardId);
    const prior = this.creationEvidence.get(key);
    if (!view?.card.created || view.card.redacted || view.card.conversationKey !== key) {
      if (this.creationEvidence.delete(key)) this.bumpCreationEvidence();
      return;
    }
    const contexts: AppCreationContext[] = [];
    for (const record of this.svc.recordsOf(cardId)) {
      if (record.d.recordType !== 'created' || record.d.cardId !== cardId) continue;
      const valid = workCardRecordStoreSchema.validate(record.d, { countDroppedField: () => {} } as never);
      if (!valid) continue;
      const source = valid.source as { conversationKey?: unknown } | undefined;
      const context: AppCreationContext = {
        v: 1,
        source: {
          kind: 'work-board-card', cardId,
          ...(record.origin && record.origin.length <= 256 ? { originMachineId: record.origin } : {}),
          ...(typeof source?.conversationKey === 'string' && source.conversationKey.length > 0 && source.conversationKey.length <= 256 && !/[\u0000-\u001f\u007f]/.test(source.conversationKey) ? { sourceConversationKey: source.conversationKey } : {}),
          ...(typeof valid.projectKey === 'string' ? { projectKey: valid.projectKey } : {}),
        },
      };
      Object.freeze(context.source);
      contexts.push(Object.freeze(context));
    }
    if (!contexts.length) {
      if (this.creationEvidence.delete(key)) this.bumpCreationEvidence();
      return;
    }
    const first = contexts[0]!;
    const signature = JSON.stringify(first);
    // This conservative local observation does not repair the underlying card-key replacement substrate.
    const conflict = prior?.conflict === true || contexts.some((context) => JSON.stringify(context) !== signature)
      || (prior !== undefined && JSON.stringify(prior.creationContext) !== signature);
    const next = Object.freeze({ conversationKey: key, cardId, creationContext: first, conflict });
    if (prior && JSON.stringify(prior) === JSON.stringify(next)) return;
    this.creationEvidence.set(key, next);
    this.bumpCreationEvidence();
  }

  private bumpCreationEvidence(): void {
    this.creationEvidenceVersion++;
    this.creationEvidenceItems = Object.freeze([...this.creationEvidence.values()]);
  }

  private ensureConversations(): void { for (const id of this.svc.cardIds()) this.ensureConversation(id); }

  removeConversation(conversationKey: string): void { this.seams.conversation.remove(conversationKey); }

  /** The conversations the lists leave out (§2); none while the feature is switched off. */
  /** An old empty placeholder is not a human conversation to open. Reads never create one. */
  conversationAvailable(cardId: string): boolean {
    const v = this.svc.view(cardId);
    if (!v || !this.seams.conversation.exists(v.card.conversationKey)) return false;
    return !isAgentInternalCard(v.card) || this.svc.startedAt(cardId) !== null || v.card.notes.some(note => note.eventIds.length > 0) || this.pendingNotes.has(v.card.conversationKey);
  }

  hiddenConversationKeys(): Set<string> { return this.svc.hiddenConversationKeys(); }

  private checkJournalGrowth(): void {
    if (this.journalSignalled) return;
    let bytes = 0;
    try { bytes = this.seams.journalBytes(); } catch { return; /* @silent-fallback-ok: a signal only; an unreadable size is retried on the next write */ }
    if (bytes > JOURNAL_SIGNAL_BYTES) {
      this.journalSignalled = true;
      this.seams.degradation('work-board-journal-large', { bytes, limit: JOURNAL_SIGNAL_BYTES, spec: 'docs/specs/work-board-asks.md', kind: WORK_CARD_RECORD_KIND });
    }
  }

  // ── multi-machine reads ────────────────────────────────────────────────────

  noteJournalExchange(machineId: string, peerAdvert: Record<string, { incarnation: string; lastSeq: number }>, held: Record<string, { incarnation: string; lastSeq: number }>): void {
    const a = peerAdvert[WORK_CARD_RECORD_KIND]; const h = held[WORK_CARD_RECORD_KIND];
    this.exchanges.set(machineId, { at: this.now(), advertSeq: a ? a.lastSeq : null, advertIncarnation: a ? a.incarnation : null, heldSeq: h ? h.lastSeq : null, heldIncarnation: h ? h.incarnation : null });
  }

  /** Called on every lease observation: remembers the last OTHER holder, and fires the ownership change. */
  noteLeaseHolder(): void {
    const holder = this.seams.leaseHolder();
    const selfNow = holder === this.seams.machineId;
    if (holder && !selfNow) this.lastOtherHolder = holder;
    if (selfNow && !this.selfWasHolder) this.quietHolderSince = this.now();
    if (selfNow !== this.selfWasHolder) { this.selfWasHolder = selfNow; if (this.started) this.controller.onOwnershipChange(); }
  }

  private caughtUpWith(machineId: string, sinceMs: number): boolean {
    const e = this.exchanges.get(machineId);
    if (!e || e.at <= sinceMs) return false; // no exchange completed after the takeover
    if (e.advertSeq === null) return true; // the peer advertised no work-card stream: nothing to hold
    return e.heldIncarnation === e.advertIncarnation && e.heldSeq !== null && e.heldSeq >= e.advertSeq;
  }

  /**
   * §6 "Previous owner caught up": an exchange with that machine COMPLETED after the takeover, and
   * what this machine holds of its work-card stream reaches the head that exchange advertised (same
   * incarnation; a gapped or quarantined stream holds less and so is not caught up). The machines
   * that count: the last other lease holder seen, and every other machine that wrote a record on
   * this card. With none, there is no previous owner to wait for.
   */
  previousOwnerCaughtUp(conversationKey: string, sinceMs: number): boolean {
    const peers = new Set<string>();
    if (this.lastOtherHolder) peers.add(this.lastOtherHolder);
    const cardId = this.svc.cardIdForConversation(conversationKey);
    if (cardId) for (const r of this.svc.recordsOf(cardId)) { if (r.origin && r.origin !== this.seams.machineId) peers.add(r.origin); }
    for (const p of peers) if (!this.caughtUpWith(p, sinceMs)) return false;
    return true;
  }

  /** A peer whose work-card stream this machine is behind by more than one sync interval. */
  behind(): { machineId: string; since: string } | null {
    const now = this.now();
    for (const [machineId, e] of this.exchanges) {
      if (e.advertSeq === null) continue;
      const current = e.heldIncarnation === e.advertIncarnation && e.heldSeq !== null && e.heldSeq >= e.advertSeq;
      if (!current && now - e.at > SYNC_INTERVAL_MS) return { machineId, since: new Date(e.at).toISOString() };
    }
    return null;
  }

  lastWrittenOn(v: CardView): string | null {
    const recs = this.svc.recordsOf(v.card.cardId);
    return recs.length ? recs[recs.length - 1].origin : null;
  }

  repliedAfterQuestion(v: CardView): boolean {
    const q = v.card.openQuestion; if (!q) return false;
    const last = this.seams.conversation.lastPersonMessageAt(v.card.conversationKey);
    return !!last && last > q.at;
  }

  brokenAttachments(v: CardView): string[] {
    const out: string[] = [];
    for (const l of v.card.links) {
      if (!('attachmentId' in l)) continue;
      const a = this.seams.conversation.attachment(l.attachmentId);
      if (!a || a.purged || a.sha256 !== l.sha256) out.push(l.attachmentId);
    }
    return out;
  }

  // ── time ───────────────────────────────────────────────────────────────────

  dayOf(ms: number): { day: string; resetsAt: string } {
    const tz = this.seams.timezone();
    let day: string;
    try { day = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); }
    catch { day = new Date(ms).toISOString().slice(0, 10); /* @silent-fallback-ok: an unknown timezone name falls back to the UTC day */ }
    return {
      day,
      // Worked out only when read: the board asks for hundreds of days per view and needs no end of any.
      get resetsAt() {
        // The next day boundary: step forward in 15-minute slices until the formatted day changes (≤ 96 steps).
        let t = ms;
        for (let i = 0; i < 100; i++) {
          t += 15 * 60_000;
          let d: string;
          try { d = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); } catch { d = new Date(t).toISOString().slice(0, 10); /* @silent-fallback-ok: as above */ }
          if (d !== day) break;
        }
        const slice = 15 * 60_000;
        return new Date(Math.floor(t / slice) * slice).toISOString();
      },
    };
  }

  when(iso: string): string {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return iso;
    try { return new Intl.DateTimeFormat('en-US', { timeZone: this.seams.timezone(), month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(t)); }
    catch { return new Date(t).toISOString().slice(0, 16).replace('T', ' '); /* @silent-fallback-ok: an unknown timezone name falls back to UTC */ }
  }
}
