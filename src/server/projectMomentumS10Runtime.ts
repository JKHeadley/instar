/**
 * Project Momentum S10 runtime wiring (docs/specs/project-momentum-s10-continuation.md). Built by
 * projectMomentumRuntime only when Momentum is on; every behaviour here also re-reads `projectMomentum.enabled` and the
 * S10 version gate (`stateSync.projectMomentumS10` on every pool machine) live. With the gate closed no binding is in
 * S10 mode, no S10 record is written, and every path is S7's.
 *
 * It owns, on this machine:
 * - the delivery ledger (§4.1) and the per-session injection lock (new in S10);
 * - the intake's reserve-and-inject for Chief of Staff injects (§4.2) and stopgap actions (§6);
 * - the guard pass on the owning machine: the two input reads, D2's cancel rule, `outcome-unknown`, the
 *   capture-unavailable recovery, `held-unresolved` and its repair (clear, then respawn with the owner re-queue), the
 *   takeover fence bound and the drain (§4.3);
 * - the binding mode decision (§2) and its replicated read model;
 * - the turn-end trigger with its per-key mesh-nudge rate limit (§5);
 * - the send log observer at the literal-send funnel (§4.1).
 *
 * E2E-PAIRING: tests/e2e/project-momentum-s10-alive.test.ts drives the production path (one Stop with a marked,
 * delivered prompt produces a consumed reservation, a wake-receipt and a stall-to-next-step value).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { MomentumDeliveryLedger, SessionInjectionLock, reserveAndInject, decideRelease, repairStep, pickOwnerRequeue, decideBindingMode, enrolledListing, turnSeqGap, S10_LIMITS, type IntakeDeps, type IntakeOutcome, type Reservation } from '../core/MomentumDeliveryReservation.js';
import { composerHmac, stopgapDeliveryId, type TurnScan } from '../core/MomentumWakeReceipt.js';
import { observeCodexComposerFrame, type CodexComposerFrame } from '../core/CodexComposerAdapter.js';
import { StuckInputSentinel, classifyPromptTextPresentation } from '../core/StuckInputSentinel.js';
import { CodexRolloutTailer } from '../core/MomentumCodexTurnEnds.js';
import { ClaudeTranscriptReceipts, deriveClaudeBinding, type DerivedClaudeBinding } from '../core/MomentumClaudeTurnReceipts.js';
import { MomentumSendLog, attributeSends, prefixWithoutSend } from '../core/MomentumSendLog.js';
import { observeLiteralSends, withLiteralSendSource } from '../core/tmuxLiteralSend.js';
import { gatedS10Write, deliveryStuckLineage, type BindingMode, type DeliverySource } from '../core/ProjectMomentumRecords.js';
import { computeBackgroundHold, stallEntries, stallMeasure, type S10Config } from '../core/MomentumContinuation.js';
import { s10Evidence, replicatedReservation, wakeIntentById, type S10CaptureDeps } from '../core/MomentumS10.js';
import { openEpisode } from '../core/MomentumCaptureService.js';
import { CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { boundedHead } from '../core/boundedInput.js';

/** The engine branch keys off the shared per-engine constant (2.0 Rule 30), as the Codex capture does. */
const isCodexSession = (s: { framework?: string }): boolean => s.framework === CODEX_CLI_FRAMEWORK;
import type { TurnEndEvent } from '../core/MomentumTurnEndQueue.js';
import { momentumDegradationReporter } from '../core/momentumDegradationReporter.js';
import type { ChainLinkRecord } from '../core/ChiefOfStaffStore.js';

export interface S10Session { id?: string; tmuxSession: string; telegramTopicId?: number; framework?: string; startedAt: string; cwd?: string }

export interface S10RuntimeDeps {
  stateDir: string;
  machineId: string;
  enabled: () => boolean;
  gateOpen: () => boolean;
  holdsLease: () => boolean;
  union: () => MomentumUnionRead;
  /** The raw Momentum writer (this runtime gates every S10 shape itself). */
  write: (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => { outcome: string };
  runningSessions: () => S10Session[];
  sessionWorkState?: (tmux: string) => Promise<'working' | 'idle' | 'indeterminate'>;
  /** Instar's own session record for a tmux name: its Claude session id and the account config home it runs under. */
  claudeRecord?: (tmux: string) => { claudeSessionId: string | null; configHome: string | null; cwd: string | null } | null;
  captureCodexFrame?: (tmux: string) => CodexComposerFrame | null;
  capturePane?: (tmux: string) => string | null;
  /** An ANSI capture (`capture-pane -e`), for the ghost-text check on the Claude prompt line. */
  capturePaneAnsi?: (tmux: string) => string | null;
  sendKey?: (tmux: string, key: string) => boolean;
  /** Type text into the pane (the server's inject path); false = nothing was sent. */
  typeInto?: (tmux: string, topicId: number, text: string, recheck?: () => boolean) => boolean | Promise<boolean>;
  /** Respawn through the existing session refresh (resumes with history). */
  respawn?: (tmux: string) => Promise<{ ok: boolean }>;
  /** The durable inbound queue's enqueue under a derived id; null when the queue is off. */
  requeue?: (() => ((topicId: string, messageId: string, payload: string) => boolean) | null);
  /** The StuckInputSentinel's "escalation finished" signal for the session's current prompt text. */
  escalationFinished?: (tmux: string) => boolean;
  fencingStale?: (conversationKey: string) => boolean;
  standDown?: (tmux: string) => boolean;
  ownerUserId?: () => number | null;
  /** The machine that owns the conversation's session now (SessionOwnershipRegistry), or null when unowned. */
  ownerOf?: (conversationKey: string) => string | null;
  /** The lease holder's machine id (for the mesh nudge), or null. */
  leaseHolder?: () => string | null;
  meshSend?: (machineId: string, command: Record<string, unknown>) => Promise<unknown>;
  /** The legacy stopgap wake (S7 / unenrolled): an agent message to the session, as the script's send did. */
  routerSend?: (toSession: string, toMachine: string, subject: string, body: string) => Promise<boolean>;
  /** Fingerprints and event times of linked sources (the chain baseline and the chain window). */
  readSources?: (ids: string[]) => Promise<Map<string, { fp: string | null; eventAt: number | null }>>;
  /** The linked source ids of a project's nodes (for the baseline read). */
  linkedSourceIds?: (conversationKey: string) => string[];
  /** Live subagents of a Claude session (SubagentTracker). */
  liveSubagents?: (claudeSessionId: string) => Array<{ agentId: string; startedAt: number }>;
  cos?: {
    recordChainLink?: (k: string, link: ChainLinkRecord) => { outcome: string };
    recordBackgroundLive?: (k: string, attemptKey: string, isVoid: boolean) => { outcome: string };
    allowedBy?: (k: string) => 'none' | 'chain' | 'floor' | 'backoff' | null;
    markDirty?: (k: string) => void;
    isOwnerPaused?: (k: string) => boolean;
    isParked?: (k: string) => boolean;
  };
  config: () => S10Config;
  tickOne?: (k: string) => Promise<unknown>;
  /** A turn-end line for the conversation is still waiting in the durable queue (internal D2). */
  queuePending?: (conversationKey: string) => boolean;
  log?: (m: string) => void;
}

export type StopgapAction = 'wake' | 'enter' | 'tab';
export interface StopgapRequest { action: StopgapAction; seq: number; idleStartMs?: number; subject?: string; body?: string; toSession?: string; toMachine?: string }

const LEGACY_COMPOSER_HELD = /idle with open work|AGENT MESSAGE|\[telegram:|Project Alignment check/i;
const LEGACY_BUSY = /esc to interrupt|Working \(|\bThinking\b|background task/i;

/** The stopgap's legacy composer check, carried over unchanged (§6: for S7 and unenrolled projects). */
export function legacyComposerHoldsText(scr: string): boolean {
  const lines = scr.trim().split('\n').filter((l) => l.trim());
  const bottom = lines.slice(-10).join('\n');
  const prompt = lines.slice(-4).filter((l) => l.trimStart().startsWith('›'));
  if (prompt.length && !LEGACY_COMPOSER_HELD.test(prompt[prompt.length - 1])) return false;
  if (/^\s*tab to queue message\s*$/m.test(bottom)) return true;
  if (LEGACY_BUSY.test(bottom)) return false;
  return LEGACY_COMPOSER_HELD.test(bottom);
}

/**
 * The Claude prompt-line reader (StuckInputSentinel's), compared against the full injected text (internal N7). The pane
 * shows only the prompt line, so `exact` needs the visible line to be the start of the typed text (which opens with the
 * delivery's own key or wake id) AND the whole typed text's HMAC to match a single visible line; anything else present
 * is `present` without an exact match, which is never cleared (it goes to the respawn step instead).
 */
export function observeClaudePromptLine(pane: string | null, typedText: string, hmacKey: string, expectedHmac: string | null, ansiPane: string | null = null): { obs: 'present' | 'cleared' | 'unknown'; exact: boolean } {
  if (pane === null || !pane.includes('❯')) return { obs: 'unknown', exact: false };
  const located = StuckInputSentinel.locatePromptText(pane.split('\n'));
  if (!located || !located.text) return { obs: 'cleared', exact: false };
  // The harness's dim ghost suggestion is an empty box; a capture that cannot tell is unknown (fail closed).
  const presentation = ansiPane ? classifyPromptTextPresentation(ansiPane, located.text) : 'inconclusive';
  if (presentation === 'ghost') return { obs: 'cleared', exact: false };
  if (presentation === 'inconclusive') return { obs: 'unknown', exact: false };
  const exact = !!expectedHmac && composerHmac(located.text, hmacKey) === expectedHmac;
  void typedText;
  return { obs: 'present', exact };
}

/**
 * §6: the stopgap's own behaviour, now executed by the intake for an S7 or unenrolled project: the wake text goes out as
 * the script's agent message did, and an Enter or Tab press follows a composer read (the script's `composer_holds_text`).
 */
export async function legacyStopgapExecute(x: { tmuxSession: string; routerSend?: S10RuntimeDeps['routerSend']; capturePane?: S10RuntimeDeps['capturePane']; sendKey?: S10RuntimeDeps['sendKey'] }, req: StopgapRequest): Promise<{ status: number; body: Record<string, unknown> }> {
  if (req.action === 'wake') {
    if (!x.routerSend) return { status: 503, body: { error: 'no-send-path' } };
    let ok = false;
    try { ok = await x.routerSend(req.toSession ?? x.tmuxSession, req.toMachine ?? 'local', (req.subject ?? 'Project Alignment check').slice(0, 200), (req.body ?? '').slice(0, 8000)); } catch { return { status: 503, body: { error: 'send-unconfirmed' } }; } // @silent-fallback-ok: a throw may come after the message left, so it is named apart from an explicit failure
    return { status: ok ? 200 : 503, body: ok ? { action: 'wake', mode: 's7' } : { error: 'send-failed' } };
  }
  const scr = x.capturePane?.(x.tmuxSession) ?? null;
  if (scr === null) return { status: 503, body: { error: 'pane-unreadable' } };
  if (!legacyComposerHoldsText(scr)) return { status: 200, body: { action: req.action, pressed: false, mode: 's7' } };
  const k = req.action === 'tab' || /^\s*tab to queue message\s*$/m.test(scr) ? 'Tab' : 'Enter';
  const pressed = x.sendKey?.(x.tmuxSession, k) === true;
  return { status: 200, body: { action: req.action, pressed, key: k, mode: 's7' } };
}

export function buildS10Runtime(d: S10RuntimeDeps) {
  const ledger = new MomentumDeliveryLedger(d.stateDir, { machineId: d.machineId });
  const sessionLock = new SessionInjectionLock();
  const codexTailer = new CodexRolloutTailer(path.join(d.stateDir, 'project-momentum', 'codex-cursors'));
  const claude = new ClaudeTranscriptReceipts(path.join(d.stateDir, 'project-momentum', 'claude-cursors'));
  const active = () => { try { return d.enabled() && d.gateOpen(); } catch { return false; } }; // @silent-fallback-ok: an unreadable gate is closed
  // S10 shapes are safe to write whenever every pool machine reads them (the pool gate), whether or not the flag is on:
  // a draining binding keeps its read model and its repair requests current after the flag goes off (reviewer 3).
  const poolGate = () => { try { return d.gateOpen() === true; } catch { return false; } }; // @silent-fallback-ok: an unreadable pool is closed
  const gatedWrite = gatedS10Write(poolGate, d.write);
  /** A delivery-stuck request the pool gate refused (an older peer is in the pool) is kept on this machine and reported. */
  const localRepairs = path.join(d.stateDir, 'project-momentum', 'reservations', 'local-repair-requests.jsonl');
  const topicOf = (key: string): number | null => { const m = /^telegram:(\d+)$/.exec(key); return m ? Number(m[1]) : null; };
  const sessionFor = (key: string): S10Session | null => { const t = topicOf(key); return t === null ? null : d.runningSessions().find((s) => s.telegramTopicId === t) ?? null; };
  const isProjectSession = (tmux: string) => d.runningSessions().some((s) => s.tmuxSession === tmux && typeof s.telegramTopicId === 'number');
  const sendLog = new MomentumSendLog(d.stateDir, isProjectSession);
  const unobserve = observeLiteralSends((e) => {
    if (!active() && ledger.bindings().length === 0) return;
    sendLog.observe(e);
    // The exact typed text (the intake's tag prefix included) is what the input readers compare against (internal N7).
    if (e.tag.source === 'reserved' && e.tag.deliveryId) {
      const row = ledger.rowFor(e.tag.deliveryId);
      const cur = row ? ledger.snapshot(row.bindingKey).current : null;
      if (row && cur && cur.deliveryId === e.tag.deliveryId) ledger.noteText(row.bindingKey, cur.deliveryId, cur.generation, { textHmac: composerHmac(e.text, ledger.hmacKey()), textLines: e.text.split('\n').length, textPrefix: e.text.slice(0, 200) });
    }
  });
  const rolloutOf = new Map<string, string>(); // conversation key → the verified rollout (set by the Codex capture)
  const transcriptOf = new Map<string, DerivedClaudeBinding>();
  const reported = new Set<string>();

  const publishReservation = (key: string): void => {
    const snap = ledger.snapshot(key);
    const r = snap.current;
    gatedWrite({ type: 'delivery-reservation', conversationKey: key, keyParts: ['reservation', key], body: {
      ...(snap.takeover?.fenced ? { fencedTakeover: deliveryStuckLineage(key, JSON.stringify([d.machineId, snap.takeover.since])) } : {}),
      conversationKey: key, ownerMachineId: d.machineId, mode: snap.mode, generation: snap.generation, deliveryId: r?.deliveryId ?? null, aliases: r?.aliases ?? [],
      source: r?.source ?? null, episodeKey: r?.episodeKey ?? null, state: r?.state ?? null, ...(r?.heldUnresolved ? { heldUnresolved: r.heldUnresolved.subCause } : {}), ...(r?.settledAt ? { settledAt: r.settledAt } : {}), at: Date.now(),
    } });
  };

  /** §2: evidence for S10 mode (a verified rollout and cursor for Codex, a derived transcript binding for Claude). */
  const evidenceFor = (key: string, e: TurnEndEvent | null): boolean => {
    const s = sessionFor(key);
    if (!s) return false;
    if (isCodexSession(s)) {
      const ro = e?.rolloutPath ?? rolloutOf.get(key) ?? null;
      const ok = !!ro && codexTailer.cursorOf(ro) !== null;
      if (!ok && !reported.has(`ro:${key}`)) { reported.add(`ro:${key}`); s10Evidence('rollout-unavailable', key); }
      if (ok) reported.delete(`ro:${key}`);
      return ok;
    }
    return !!transcriptOf.get(key) || !!(e?.transcriptPath);
  };

  const decideMode = (key: string, e: TurnEndEvent | null, atEpisodeBoundary: boolean): BindingMode => {
    const current = ledger.mode(key);
    let gateOpen = false;
    try { gateOpen = d.gateOpen() === true; } catch { gateOpen = false; } // @silent-fallback-ok: an unreadable gate is closed
    const flagOn = d.enabled();
    // The evidence is read only while S10 can run, so a closed gate writes no S10 evidence at all.
    const next = decideBindingMode({ current, gateOpen, flagOn, evidence: gateOpen && flagOn ? evidenceFor(key, e) : false, heldDelivery: !!ledger.held(key), atEpisodeBoundary });
    if (next !== current) { const set = ledger.setMode(key, next); publishReservation(key); if (set === 'draining') s10Evidence('draining', key); return set; }
    return current;
  };

  // ── the turn-end trigger and its mesh-nudge rate limit (§5) ──
  const nudgeState = new Map<string, { inFlight: boolean; lastAt: number; pending: boolean }>();
  const trigger = (key: string): void => {
    if (d.holdsLease()) { void d.tickOne?.(key)?.catch?.(() => { /* @silent-fallback-ok: the timer pass is the backstop */ }); return; }
    const holder = d.leaseHolder?.() ?? null;
    if (!holder || !d.meshSend) return; // the timer pass covers it
    const st = nudgeState.get(key) ?? { inFlight: false, lastAt: 0, pending: false };
    nudgeState.set(key, st);
    const now = Date.now();
    if (st.inFlight || now - st.lastAt < 10_000) { st.pending = true; return; } // merged into the next one
    st.inFlight = true; st.lastAt = now; st.pending = false;
    void d.meshSend(holder, { type: 'momentum-turn-end', conversationKey: key }).catch(() => null).finally(() => { // @silent-fallback-ok: the reply is ignored; the timer pass covers a lost nudge
      st.inFlight = false;
      if (st.pending) { const t = setTimeout(() => trigger(key), Math.max(0, 10_000 - (Date.now() - st.lastAt))); t.unref?.(); }
    });
  };

  /** Owner-opened (§5): an owner message typed into the session between the previous turn end and this turn's opening. */
  const ownerOpened = (key: string, scan: TurnScan): boolean => {
    const s = sessionFor(key);
    const owner = d.ownerUserId?.() ?? null;
    if (!s || owner === null || scan.turnOpenedAt === null) return false;
    const prior = ledger.snapshot(key).localReceipts.filter((r) => r.turnEndAt < scan.turnOpenedAt!).pop()?.turnEndAt ?? scan.turnOpenedAt - 60 * 60_000;
    const rows = sendLog.rows(s.tmuxSession, prior);
    const opening = rows.filter((r) => r.at <= scan.turnOpenedAt! + 1_000).pop();
    return !!opening && opening.kind === 'inbound' && opening.fromUserId === owner;
  };

  /** Send-log attribution and the prefix audit for the turn just captured (evidence only). */
  const auditSends = (key: string, e: TurnEndEvent, scan: TurnScan): void => {
    const s = sessionFor(key); if (!s) return;
    const prior = ledger.snapshot(key).localReceipts.filter((r) => r.turnEndAt < e.at).slice(-2, -1)[0]?.turnEndAt ?? (scan.turnOpenedAt ?? e.at) - 60 * 60_000;
    const sends = sendLog.rows(s.tmuxSession, prior);
    const queued = new Map<string, number>();
    for (const sd of sends) if (scan.turnOpenedAt !== null && sd.at > scan.turnOpenedAt && sd.at < e.at && (scan.userHeads ?? []).some((h) => h && sd.head.includes(h.slice(0, 60)))) queued.set(sd.sendId, scan.turnOpenedAt);
    const boundaries = [...(scan.turnOpenedAt !== null ? [{ session: s.tmuxSession, kind: 'open' as const, at: scan.turnOpenedAt }] : []), { session: s.tmuxSession, kind: 'end' as const, at: e.at }];
    const att = attributeSends(sends.filter((x) => x.at <= e.at), boundaries, queued);
    if (att.doubleSends > 0) s10Evidence('double-send', key, { turns: att.doubleSends });
    att.unattributed.forEach(() => s10Evidence('unattributed-send', key));
    const pws = prefixWithoutSend((scan.userHeads ?? []).map((h) => ({ at: scan.turnOpenedAt ?? e.at, text: h })), sends);
    if (pws > 0) s10Evidence('prefix-without-send', key, { n: pws });
  };

  const captureDeps: S10CaptureDeps = {
    gateOpen: active, machineId: d.machineId, ledger, config: d.config, decideMode, publishReservation,
    eventTimes: d.readSources ? async (ids) => { const m = await d.readSources!(ids); return new Map([...m].map(([k, v]) => [k, v.eventAt])); } : undefined,
    recordChainLink: d.cos?.recordChainLink, recordBackgroundLive: d.cos?.recordBackgroundLive,
    ownerOpened, trigger, auditSends,
  };

  /** §5 background hold at capture: live subagents and background tasks started in this turn, never one that held before. */
  const backgroundHoldFor = (key: string, claudeSessionId: string | null, startedInTurn: number, stopAt: number, turnOpenedAt: number | null): TurnEndEvent['backgroundHold'] => {
    if (!claudeSessionId) return null;
    const r = d.union();
    const heldBefore = new Set<string>();
    if (r.complete) for (const e of r.entries) {
      const b = (e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown> });
      if (b.recordType !== 'stop-record' || b.conversationKey !== key) continue;
      const h = b.body?.backgroundHold as { taskKey?: string; untilMs?: number } | undefined;
      if (h && typeof h.taskKey === 'string' && typeof h.untilMs === 'number' && h.untilMs <= stopAt) heldBefore.add(h.taskKey);
    }
    let subs: Array<{ agentId: string; startedAt: number }> = [];
    try { subs = d.liveSubagents?.(claudeSessionId) ?? []; } catch { subs = []; } // @silent-fallback-ok: no tracker reading is no subagent hold (Known gap 8)
    const prevEnd = ledger.snapshot(key).localReceipts.slice(-1)[0]?.turnEndAt ?? null;
    return computeBackgroundHold({ stopAt, prevTurnEndAt: prevEnd, liveSubagents: subs, openTasks: startedInTurn > 0 ? [{ taskKey: `turn:${claudeSessionId}:${turnOpenedAt ?? stopAt}`, startedAt: turnOpenedAt ?? stopAt }] : [], heldBefore });
  };

  /** The Claude Stop path's S10 enrichment: the server-derived binding, the transcript scan and the background hold. */
  const claudeStop = (key: string, tmux: string, payload: Record<string, unknown>, stopAt: number): { fields: Partial<TurnEndEvent>; commit: () => void } | null => {
    if (!active() && ledger.mode(key) === 's7') return null;
    const rec = d.claudeRecord?.(tmux) ?? null;
    const b = rec ? deriveClaudeBinding(rec) : null;
    if (!b) return null;
    transcriptOf.set(key, b);
    const scan = claude.scanAtStop(b, { sessionId: typeof payload.session_id === 'string' ? payload.session_id : null, transcriptPath: typeof payload.transcript_path === 'string' ? payload.transcript_path : null }, stopAt);
    return {
      fields: { turnId: scan.scan.turnId, turnSeq: scan.scan.turnSeq, receipt: scan.scan, transcriptPath: scan.transcriptPath, bindingMismatch: scan.bindingMismatch, backgroundHold: backgroundHoldFor(key, b.claudeSessionId, scan.backgroundTasksStarted, stopAt, scan.scan.turnOpenedAt) },
      commit: scan.commit,
    };
  };

  const noteRollout = (key: string, rollout: string): void => { rolloutOf.set(key, rollout); };
  /** §2, R92: a Codex session whose rollout lookup resolved nothing stays in S7 mode; recorded once while S10 can run. */
  const noteRolloutUnavailable = (key: string): void => {
    if (!active() || reported.has(`ro:${key}`)) return;
    reported.add(`ro:${key}`); s10Evidence('rollout-unavailable', key);
  };

  /**
   * The binding's mode at execution (§4.3, §6). An `s10` binding whose gate or flag has closed leaves S10 mode now (to
   * `draining` while a delivery is held), so no send ever goes out unreserved between the switch and the next guard pass.
   */
  const modeAtExecution = (key: string): BindingMode | 'takeover-unfenced' => {
    // R105: until a takeover is fenced nothing is reserved or typed here, whatever the mode reads.
    if (active() && ledger.takeoverPending(key)) return 'takeover-unfenced';
    const m = ledger.mode(key);
    if (m === 's10' && !active()) { const next = ledger.setMode(key, 's7'); publishReservation(key); return next; }
    return m;
  };

  // ── the intake (§4.1 step 2, §4.2, §6) ──
  const intakeDeps = (): IntakeDeps => ({
    ledger, sessionLock,
    fencingStale: (k) => d.fencingStale?.(k) === true,
    standDown: (tmux) => d.standDown?.(tmux) === true,
    workState: async (tmux) => (d.sessionWorkState ? d.sessionWorkState(tmux) : 'indeterminate'),
    freshest: async (k, triggeringTurnId, budgetMs) => {
      // Sample the session's rollout or transcript end and catch capture up through it, within the budget (GPT v-2).
      const deadline = Date.now() + budgetMs;
      const s = sessionFor(k);
      if (!s) return 'unknown';
      if (isCodexSession(s)) {
        const ro = rolloutOf.get(k); if (!ro) return 'unknown';
        const peek = codexTailer.peekTurnAfter(ro, triggeringTurnId);
        if (Date.now() > deadline) return 'unknown';
        return peek === 'newer-turn' ? 'newer' : peek === 'none' ? 'triggering' : 'unknown';
      }
      const b = transcriptOf.get(k); if (!b) return 'unknown';
      const peek = claude.peekTurnAfter(b, triggeringTurnId);
      if (Date.now() > deadline) return 'unknown';
      return peek === 'newer-turn' ? 'newer' : peek === 'none' ? 'triggering' : 'unknown';
    },
    type: async (tmux, text, recheck) => {
      const t = d.runningSessions().find((s) => s.tmuxSession === tmux)?.telegramTopicId;
      if (typeof t !== 'number' || !d.typeInto) return 'not-typed';
      return await d.typeInto(tmux, t, text, recheck) ? 'typed' : 'not-typed';
    },
    hmac: (text) => composerHmac(text, ledger.hmacKey()),
  });

  /** The chain baseline (§7.2): read just before `reserve`, outside the lock, with a 10-second timeout. */
  const baselineFor = async (key: string): Promise<Reservation['baseline']> => {
    if (!d.readSources || !d.linkedSourceIds) return null;
    const ids = d.linkedSourceIds(key);
    if (ids.length === 0) return { fingerprints: {}, readAt: Date.now() };
    try {
      const m = await Promise.race([d.readSources(ids), new Promise<null>((r) => { const t = setTimeout(() => r(null), S10_LIMITS.baselineReadTimeoutMs); t.unref?.(); })]);
      if (!m) return null;
      const fps: Record<string, string> = {};
      for (const [id, v] of m) { if (!v.fp) return null; fps[id] = v.fp; }
      return { fingerprints: fps, readAt: Date.now() };
    } catch { return null; } // @silent-fallback-ok: a failed baseline read stores none, which later gives chain-order-unknown (ordinary pacing)
  };

  const triggeringTurnFor = (key: string, episodeKey: string | null): string | null => {
    if (!episodeKey) return null;
    const r = d.union(); if (!r.complete) return null;
    const ep = openEpisode(r.entries, key);
    const b = ep && ep.episodeKey === episodeKey ? (ep as unknown as Record<string, unknown>) : null;
    return b && typeof b.triggeringTurnId === 'string' ? b.triggeringTurnId : null;
  };

  /**
   * §4.2: the Chief of Staff executor's inject on the owning machine. In an S10 binding it reserves before it injects:
   * a Momentum wake (`[momentum-wake W]` in the text) is one delivery W with the executor's key K as its alias; anything
   * else is K, source `cos`. Returns null when the binding is not in S10 mode (the caller takes the legacy path).
   */
  const cosInject = async (a: { conversationKey: string; idempotencyKey: string; text: string; tmux: string; momentumWakeId?: string; momentumEpisodeKey?: string; beforeInject?: () => boolean }): Promise<{ injectId: string; refused?: 'turn-running' | 'momentum-outstanding' | 'draining' | 'reservation-unknown' | 'stale-generation' | 'terminal' | 'momentum-observation-changed' } | null> => {
    const mode = modeAtExecution(a.conversationKey);
    if (mode === 'takeover-unfenced') return { injectId: `${a.tmux}:${a.idempotencyKey}:reservation-unknown`, refused: 'reservation-unknown' };
    if (mode === 's7') return null;
    if (mode === 'draining') return { injectId: `${a.tmux}:${a.idempotencyKey}:draining`, refused: 'draining' };
    // The wake's id and episode come typed on the signed claim, never from its text (reviewer 6).
    const wakeId = typeof a.momentumWakeId === 'string' && /^[0-9a-f]{8,64}$/.test(a.momentumWakeId) ? a.momentumWakeId : null;
    const episodeKey = wakeId && typeof a.momentumEpisodeKey === 'string' && a.momentumEpisodeKey.length <= 200 ? a.momentumEpisodeKey : null;
    const deliveryId = wakeId ?? a.idempotencyKey;
    const source: DeliverySource = wakeId ? 'momentum' : 'cos';
    // Every reserved nudge is typed as one line, so the prompt-line reader can see all of it and an exact match is possible.
    const full = `[chief-of-staff automated — not operator words; key ${a.idempotencyKey}] ${a.text.replace(/\s*\n\s*/g, ' ')}`;
    const baseline = source === 'momentum' ? await baselineFor(a.conversationKey) : null;
    const out: IntakeOutcome = await withLiteralSendSource({ source: 'reserved', deliveryId }, () => reserveAndInject(intakeDeps(), {
      bindingKey: a.conversationKey, session: a.tmux, deliveryId, source, aliases: wakeId ? [a.idempotencyKey] : [], episodeKey,
      triggeringTurnId: source === 'momentum' ? triggeringTurnFor(a.conversationKey, episodeKey) : null, text: full, isMomentumWake: !!wakeId, baseline, beforeInject: a.beforeInject,
    }));
    publishReservation(a.conversationKey);
    if (out.outcome === 'delivered' || out.outcome === 'existing') return { injectId: `${a.tmux}:${a.idempotencyKey}` };
    if (out.outcome === 'dropped') { s10Evidence('turn-running', a.conversationKey); return { injectId: `${a.tmux}:${a.idempotencyKey}:turn-running`, refused: 'turn-running' }; }
    if (out.outcome === 'terminal') return { injectId: `${a.tmux}:${a.idempotencyKey}:${out.state}`, refused: 'terminal' };
    if (out.outcome === 'inject-failed') throw new Error('no-live-session');
    if (out.reason === 'momentum-observation-changed') return { injectId: `${a.tmux}:${a.idempotencyKey}:momentum-observation-changed`, refused: 'momentum-observation-changed' };
    const reason = out.reason === 'momentum-outstanding' || out.reason === 'draining' || out.reason === 'reservation-unknown' || out.reason === 'stale-generation' ? out.reason : 'reservation-unknown';
    if (reason === 'momentum-outstanding') s10Evidence('momentum-outstanding', a.conversationKey);
    if (reason === 'stale-generation') s10Evidence('stale-generation', a.conversationKey);
    return { injectId: `${a.tmux}:${a.idempotencyKey}:${reason}`, refused: reason };
  };

  /**
   * §6: one stopgap action, executed here on the owning machine. The intake picks the mode when it executes: S10 reserves
   * a wake (source stopgap) and refuses a key press; draining refuses both; S7 or unenrolled does what the script did.
   */
  const stopgapExecute = async (key: string, req: StopgapRequest): Promise<{ status: number; body: Record<string, unknown> }> => {
    let paused = true; let parked = true;
    try { paused = d.cos?.isOwnerPaused?.(key) ?? false; } catch { paused = true; } // @silent-fallback-ok: unreadable is paused (the safe side)
    try { parked = d.cos?.isParked?.(key) ?? false; } catch { parked = true; } // @silent-fallback-ok: unreadable is parked (the safe side)
    if (paused) return { status: 409, body: { error: 'paused' } };
    if (parked) return { status: 409, body: { error: 'parked' } };
    const s = sessionFor(key);
    if (!s) return { status: 409, body: { error: 'no-live-session' } };
    const mode = modeAtExecution(key);
    if (mode === 'takeover-unfenced') return { status: 409, body: { error: 'reservation-unknown' } };
    if (mode === 'draining') return { status: 409, body: { error: 'draining', mode } };
    if (mode === 's10') {
      if (req.action !== 'wake') return { status: 409, body: { error: 'key-press-refused', mode } }; // a stuck wake is the sentinel's and the repair path's
      const r = d.union(); if (!r.complete) return { status: 503, body: { error: 'momentum-union-incomplete' } };
      const ep = openEpisode(r.entries, key);
      if (!ep) return { status: 409, body: { error: 'not-stalled', mode } };
      const deliveryId = stopgapDeliveryId(ep.episodeKey, req.seq);
      // Bound: 2,000 characters of the stopgap's wake body (the route already caps the body at 8,000). The wake's head
      // carries its next on-purpose step, so the head is kept, the cut is disclosed, and the markers after it always land.
      const body = (req.body ?? "You're idle with open work. Do your next step now, and post your next checkpoint time.").replace(/\s*\n\s*/g, ' ');
      const text = `[project-momentum automated — not operator words] ${boundedHead(body, 2000).replace(/\n/g, ' ')} [momentum-episode ${ep.episodeKey}] [momentum-wake ${deliveryId}]`;
      const out = await withLiteralSendSource({ source: 'reserved', deliveryId }, () => reserveAndInject(intakeDeps(), {
        bindingKey: key, session: s.tmuxSession, deliveryId, source: 'stopgap', episodeKey: ep.episodeKey, triggeringTurnId: (ep as unknown as { triggeringTurnId?: string }).triggeringTurnId ?? null, text, isMomentumWake: true,
      }));
      publishReservation(key);
      if (out.outcome === 'delivered' || out.outcome === 'existing') return { status: 200, body: { action: 'wake', mode, deliveryId } };
      if (out.outcome === 'refused') return { status: 409, body: { error: out.reason, mode } };
      if (out.outcome === 'dropped') return { status: 409, body: { error: 'turn-running', mode } };
      if (out.outcome === 'terminal') return { status: 409, body: { error: 'already-settled', state: out.state, mode } };
      return { status: 503, body: { error: 'inject-failed', mode } };
    }
    // S7 or unenrolled: the legacy behaviour, selected here (§6), so no mode the script read earlier authorizes anything.
    return legacyStopgapExecute({ tmuxSession: s.tmuxSession, routerSend: d.routerSend, capturePane: d.capturePane, sendKey: d.sendKey }, req);
  };

  /**
   * §4.1: any other Momentum-originated inject on this machine (an S12b fix wake) into an S10 binding is reserved too,
   * source `momentum`, keyed by its own wake marker (or the text's hash). Null: not an S10 binding (the legacy path).
   */
  const momentumInject = async (key: string, tmux: string, text: string, wakeId?: string, beforeInject?: () => boolean): Promise<{ delivered: boolean; dropped: string | null } | null> => {
    const mode = modeAtExecution(key);
    if (mode === 'takeover-unfenced') return { delivered: false, dropped: 'reservation-unknown' };
    if (mode === 's7') return null;
    if (mode === 'draining') return { delivered: false, dropped: 'draining' };
    // A typed wake id when the caller has one; otherwise the text's hash (never a marker parsed out of the text).
    const w = typeof wakeId === 'string' && /^[0-9a-f]{8,64}$/.test(wakeId) ? wakeId : null;
    const deliveryId = w ?? crypto.createHash('sha256').update(`${key}\u0000${text}`).digest('hex').slice(0, 32);
    const full = `[project-momentum automated — not operator words] ${text.replace(/\s*\n\s*/g, ' ')}`;
    const out = await withLiteralSendSource({ source: 'reserved', deliveryId }, () => reserveAndInject(intakeDeps(), { bindingKey: key, session: tmux, deliveryId, source: 'momentum', text: full, isMomentumWake: !!w, beforeInject }));
    publishReservation(key);
    if (out.outcome === 'delivered' || out.outcome === 'existing') return { delivered: true, dropped: null };
    if (out.outcome === 'dropped') return { delivered: false, dropped: 'turn-running' };
    if (out.outcome === 'refused') return { delivered: false, dropped: out.reason };
    if (out.outcome === 'terminal') return { delivered: false, dropped: `settled:${out.state}` };
    return { delivered: false, dropped: 'inject-failed' };
  };

  /**
   * §6: route a stopgap action to the binding's owning machine's intake (local when this machine owns it). The source is
   * set here, from the route, never from marker text.
   */
  const stopgapRoute = async (key: string, req: StopgapRequest): Promise<{ status: number; body: Record<string, unknown> }> => {
    let owner: string | null = null;
    try { owner = d.ownerOf?.(key) ?? null; } catch { owner = null; } // @silent-fallback-ok: an unreadable owner runs here only if the session is local (sessionFor), else 409
    if (owner && owner !== d.machineId) {
      if (!d.meshSend) return { status: 503, body: { error: 'owner-unreachable' } };
      try {
        const r = await d.meshSend(owner, { type: 'momentum-stopgap', conversationKey: key, action: req.action, seq: req.seq, ...(req.idleStartMs !== undefined ? { idleStartMs: req.idleStartMs } : {}), ...(req.subject ? { subject: req.subject } : {}), ...(req.body ? { body: req.body } : {}), ...(req.toSession ? { toSession: req.toSession } : {}), ...(req.toMachine ? { toMachine: req.toMachine } : {}) }) as { status?: number; body?: Record<string, unknown> } | null;
        return { status: typeof r?.status === 'number' ? r.status : 503, body: r?.body ?? { error: 'owner-no-answer' } };
      } catch { return { status: 503, body: { error: 'owner-unreachable' } }; } // @silent-fallback-ok: the stopgap takes no action on a 503 (it never acts directly)
    }
    return stopgapExecute(key, req);
  };

  /** §6 R77b: `alreadyWoken` is honoured only when this machine's ledger holds a delivery row for that episode. */
  const alreadyWokenBacked = (key: string, episodeKey: string): boolean => {
    const cur = ledger.snapshot(key).current;
    return !!cur && cur.episodeKey === episodeKey && cur.deliveringAt !== null;
  };

  /** §2, R74: establish the Codex cursor when the wake-request route first touches a binding whose lookup resolves. */
  const establishFor = (key: string): boolean => {
    const ro = rolloutOf.get(key);
    if (!ro || !codexTailer.establish(ro)) return false;
    // R74: with the cursor established and no delivery held, the binding switches to S10 at this episode boundary.
    decideMode(key, null, !ledger.held(key));
    return true;
  };

  // ── the guard pass on the owning machine (§4.1 release, escalation, repair; §4.3 drain) ──
  const clearTried = new Set<string>();
  /** Bindings whose respawn is running in this process right now (their unrespawned re-queue entry is not stale). */
  const respawnInFlight = new Set<string>();
  /** An unrespawned re-queue entry older than this, with no respawn in flight, is re-queued and cleared. */
  const PENDING_REQUEUE_STALE_MS = 2 * 60_000;
  const readInput = (key: string, r: Reservation): { obs: 'present' | 'cleared' | 'unknown'; exact: boolean } => {
    const s = sessionFor(key);
    if (!s) return { obs: 'unknown', exact: false };
    if (isCodexSession(s)) {
      const frame = d.captureCodexFrame?.(s.tmuxSession) ?? null;
      const o = observeCodexComposerFrame(frame, r.textHmac ?? '', ledger.hmacKey());
      return { obs: o, exact: o === 'present' };
    }
    return observeClaudePromptLine(d.capturePane?.(s.tmuxSession) ?? null, r.textPrefix ?? '', ledger.hmacKey(), r.textHmac, d.capturePaneAnsi?.(s.tmuxSession) ?? null);
  };

  const captureView = (key: string): { sampledEnd: number | null; cursor: number | null } => {
    const s = sessionFor(key);
    if (!s) return { sampledEnd: null, cursor: null };
    if (isCodexSession(s)) {
      const ro = rolloutOf.get(key); if (!ro) return { sampledEnd: null, cursor: null };
      const end = codexTailer.sampleEnd(ro); const cur = codexTailer.cursorOf(ro);
      return { sampledEnd: end && cur && end.ino === cur.ino ? end.size : null, cursor: cur?.offset ?? null };
    }
    const b = transcriptOf.get(key); if (!b) return { sampledEnd: null, cursor: null };
    claude.catchUpIdle(b); // trailing records with no new prompt are caught up; a new prompt is a turn not yet stopped
    const end = claude.sampleEnd(b.transcriptPath); const cur = claude.cursorOf(b.transcriptPath);
    return { sampledEnd: end && cur && end.ino === cur.ino ? end.size : null, cursor: cur?.offset ?? null };
  };

  const requestRepair = (key: string, r: Reservation, subCause: string, step: string): void => {
    const lineage = deliveryStuckLineage(key, r.deliveryId);
    const mark = ledger.markHeldUnresolved(key, subCause, step);
    if (!mark.first && !mark.reraise) return;
    const w = gatedWrite({ type: 'cos-request', conversationKey: key, keyParts: ['cos-request', lineage, String(Date.now())], body: {
      conversationKey: key, requestId: `ds-${lineage.slice(0, 24)}-${Date.now().toString(36)}`.slice(0, 64), kind: 'escalation', cause: 'delivery-stuck', subCause, step, lineage, deliveryId: r.deliveryId, sendAttempts: 0, state: 'pending', at: Date.now(),
    } });
    if (w.outcome !== 'emitted') keepLocalRepair(key, { subCause, step, deliveryId: r.deliveryId, lineage, outcome: w.outcome });
    s10Evidence('held-unresolved', key, { subCause, step, outcome: w.outcome });
    publishReservation(key);
  };

  /** A repair request that could not be written to the journal stays on this machine and is reported (reviewer 3). */
  function keepLocalRepair(key: string, row: Record<string, unknown>): void {
    try { fs.appendFileSync(localRepairs, JSON.stringify({ conversationKey: key, cause: 'delivery-stuck', ...row, at: Date.now() }) + '\n', { mode: 0o600 }); } catch { /* @silent-fallback-ok: the degradation report below is the request's voice */ }
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.repairRequest', primary: 'Write a delivery-stuck repair request to the journal', fallback: 'Keep it in this machine\'s local repair file and report it here', reason: `request not written (${String(row.outcome)}); sub-cause ${String(row.subCause)}`, impact: 'The Machine Steward sees this stuck delivery through this report instead of a Chief of Staff request.' }, key);
  }

  /**
   * §4.1 repair step 2, bounded (reviewer blocker 2). One incarnation id per held-unresolved delivery, so the owner
   * re-queue's derived ids are stable (the durable store dedupes them); at most `maxRespawnsPerDelivery` respawns, after
   * which only the repair request stands; and the re-queue runs once, only after a respawn succeeded.
   */
  // The caller holds the session lock from the final check through the restart.
  const respawnWithRequeueLocked = async (key: string, r: Reservation, s: S10Session, captureUnavailable: boolean): Promise<boolean> => {
    const rep = ledger.repairState(key, () => crypto.randomBytes(6).toString('hex'));
    if (!rep) return false;
    if (rep.respawnAttempts >= S10_LIMITS.maxRespawnsPerDelivery) { requestRepair(key, r, captureUnavailable ? 'capture-unavailable' : 'input-unreadable', 'respawn'); return false; }
    const enqueue = d.requeue?.() ?? null;
    const snap = ledger.snapshot(key);
    const lastOpen = snap.localReceipts.slice(-1)[0]?.turnOpenedAt ?? r.deliveringAt ?? null;
    const owner = d.ownerUserId?.() ?? null;
    const inbound = sendLog.rows(s.tmuxSession, lastOpen ?? 0).filter((x) => x.kind === 'inbound' && !!x.messageId && (owner === null || x.fromUserId === owner));
    // Reconcile against the user records captured through the sampled offset (post-cap 2, GPT v-3). With no capture,
    // nothing can be reconciled: every one is re-queued (Known gap 10: a double owner message is preferred to a lost one).
    const heads = captureUnavailable ? [] : snap.localReceipts.flatMap((x) => x.userHeads ?? []);
    const consumed = new Set(inbound.filter((x) => heads.some((h) => h && x.head.includes(h.slice(0, 60)))).map((x) => x.messageId!));
    // The pick is recorded before the respawn (reviewer: the respawn-then-requeue crash window). A crash after the respawn
    // re-queues exactly this pick, under the same derived ids, which the durable store dedupes.
    const pick = rep.pick ?? (rep.requeued ? [] : pickOwnerRequeue(inbound.map((x) => ({ messageId: x.messageId!, at: x.at })), lastOpen, consumed, rep.incarnation).map((p) => ({ ...p, head: inbound.find((x) => x.messageId === p.messageId)?.head ?? '' })));
    if (!rep.pick && !rep.requeued) ledger.noteRepair(key, { pick });
    if (pick.length > 0 && !enqueue) { requestRepair(key, r, 'queue-off', 'queue-off'); return false; } // R121
    // An owner message typed after the last read means the box may hold it: the respawn waits for the next pass.
    const lastRead = ledger.snapshot(key).current?.reads.slice(-1)[0]?.at ?? 0;
    if (sendLog.rows(s.tmuxSession, lastRead + 1).some((x) => x.kind === 'inbound')) return false;
    ledger.noteRepair(key, { respawnAttempts: rep.respawnAttempts + 1 });
    // Recorded on the binding before the respawn, so the re-queue survives a crash and the reservation settling.
    if (pick.length > 0) ledger.notePendingRequeue(key, { topicId: String(s.telegramTopicId), pick, respawned: false });
    respawnInFlight.add(key);
    let res: { ok: boolean };
    try { res = await (d.respawn?.(s.tmuxSession) ?? Promise.resolve({ ok: false })); } finally { respawnInFlight.delete(key); }
    if (!res.ok) { ledger.clearPendingRequeue(key); return false; }
    ledger.noteRepair(key, { respawned: true });
    if (pick.length > 0) ledger.notePendingRequeue(key, { topicId: String(s.telegramTopicId), pick, respawned: true });
    completePendingRequeue(key);
    ledger.noteRepair(key, { requeued: true, pick: [] });
    ledger.noteIncarnation(key, rep.incarnation);
    s10Evidence('repair-respawned', key);
    if (captureUnavailable) {
      // The old pane can never submit again: the delivery ends outcome-unknown (its intent settles uncertain).
      ledger.settleOutcomeUnknown(key, r.deliveryId, 'capture-unavailable');
      markStallOutcomeUnknown(key, r);
      s10Evidence('outcome-unknown', key, { why: 'capture-unavailable' });
    }
    publishReservation(key);
    return true;
  };

  /** §7.4 (R114): a delivery that ended outcome-unknown marks the stall its episode answered, so the measure counts it. */
  const markStallOutcomeUnknown = (key: string, r: Reservation): void => {
    if (!r.episodeKey) return;
    const u = d.union(); if (!u.complete) return;
    let best: { hlc: { physical: number; logical: number }; b: Record<string, unknown> } | null = null;
    for (const e of u.entries) {
      const x = e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown>; hlc?: { physical: number; logical: number } };
      if (x.recordType !== 'stop-record' || x.conversationKey !== key || !x.body || x.body.episodeKey !== r.episodeKey || !x.hlc) continue;
      if (!best || x.hlc.physical > best.hlc.physical || (x.hlc.physical === best.hlc.physical && x.hlc.logical > best.hlc.logical)) best = { hlc: x.hlc, b: x.body };
    }
    const st = best?.b.stall as Record<string, unknown> | undefined;
    if (!best || !st) return;
    d.write({ type: 'stop-record', conversationKey: key, keyParts: ['stop', r.episodeKey], body: { ...best.b, stall: { ...st, outcomeUnknown: true } } });
  };

  const queuePendingFor = (key: string): boolean => {
    try { return d.queuePending ? d.queuePending(key) : true; } catch { return true; } // @silent-fallback-ok: an unreadable queue is pending (never cancel on it)
  };

  /**
   * Finish an owner re-queue a respawn left unfinished (a crash after the respawn and before the re-queue). It runs at the
   * top of every guard pass, before any release decision, and once at boot: the fresh pane would otherwise read as two
   * idle cleared reads and the reservation would settle with the owner messages never re-queued. Each message goes in
   * once: the derived ids are stable and the durable store dedupes them, and the pending record is cleared after.
   */
  const completePendingRequeue = (key: string, opts: { boot?: boolean } = {}): boolean => {
    const p = ledger.pendingRequeue(key);
    if (!p || p.pick.length === 0) return false;
    // `respawned: false` means a crash may have landed during the respawn itself, so the session may already be fresh.
    // At boot, or once the entry is older than the bound with no respawn in flight here, it is re-queued anyway: Known
    // gap 10 prefers a duplicate owner message to a lost one, and the stable derived ids let the durable store dedupe it.
    const stale = !p.respawned && Date.now() - p.at > PENDING_REQUEUE_STALE_MS && !respawnInFlight.has(key);
    if (!p.respawned && !opts.boot && !stale) return false;
    if (!p.respawned && respawnInFlight.has(key)) return false;
    const enq = d.requeue?.() ?? null;
    if (!enq) return false; // the queue is off: kept for when it is on (the repair request already says so)
    for (const x of p.pick) if (x.head) enq(p.topicId, x.derivedId, x.head);
    ledger.clearPendingRequeue(key);
    s10Evidence('requeue-completed', key, { n: p.pick.length });
    return true;
  };

  const isIdle = async (tmux: string): Promise<boolean> => {
    try { return await d.sessionWorkState?.(tmux) === 'idle'; }
    catch { return false; } // @silent-fallback-ok: unreadable work state is never proof of idle
  };

  const guardOne = async (key: string): Promise<void> => {
    completePendingRequeue(key); // a respawned entry, or a stale unrespawned one (see completePendingRequeue)
    // §4.3: leaving S10 mode drains first (the gate closed, the flag went off, or the evidence went away).
    const mode0 = ledger.mode(key);
    if (mode0 === 's10' && !active()) { ledger.setMode(key, 's7'); publishReservation(key); }
    if (ledger.mode(key) === 'draining' && ledger.finishDrainIfSettled(key)) { publishReservation(key); return; }
    if (active() && ledger.takeoverOverdue(key)) {
      // R105: no fence within the bound. The binding stays held and one repair request is raised (the overdue flag is the
      // once-guard); there may be no reservation yet, so it is written directly.
      const takeover = ledger.snapshot(key).takeover;
      if (!takeover) return;
      const lineage = deliveryStuckLineage(key, JSON.stringify([d.machineId, takeover.since]));
      const w = gatedWrite({ type: 'cos-request', conversationKey: key, keyParts: ['cos-request', lineage, String(Date.now())], body: {
        conversationKey: key, requestId: `ds-${lineage.slice(0, 24)}-${Date.now().toString(36)}`.slice(0, 64), kind: 'escalation', cause: 'delivery-stuck', subCause: 'takeover-unfenced', step: 'fence-wait', lineage, sendAttempts: 0, state: 'pending', at: Date.now(),
      } });
      if (w.outcome !== 'emitted') keepLocalRepair(key, { subCause: 'takeover-unfenced', step: 'fence-wait', lineage, outcome: w.outcome });
      s10Evidence('takeover-unfenced', key, { outcome: w.outcome });
    }
    // The session now runs on another machine: retire this machine's copy (the new owner decides by its own reads).
    let ownerNow: string | null = null;
    try { ownerNow = d.ownerOf?.(key) ?? null; } catch { ownerNow = null; } // @silent-fallback-ok: an unreadable owner keeps the local copy (held, never typed twice)
    if (ownerNow && ownerNow !== d.machineId && !sessionFor(key) && ledger.retireMoved(key)) { s10Evidence('moved-out', key); publishReservation(key); return; }
    const r = ledger.held(key);
    if (!r) return;
    const live = sessionFor(key);
    const s = live && { ...live }; // Keep the original identity even if the session record changes in place.
    const cv = captureView(key);
    if (r.state !== 'reserved') ledger.noteCapture(key, cv.sampledEnd !== null);
    const idle = s ? await isIdle(s.tmuxSession) : false;
    if (s && ledger.held(key) !== r) return;
    const read = readInput(key, r);
    const r1 = ledger.noteRead(key, { at: Date.now(), obs: read.obs, idle, exact: read.exact }) ?? r;
    const cv2 = captureView(key); // sampled after the second idle read (GPT r5-2)
    const decision = decideRelease({
      sessionBusy: !!s && !idle,
      r: r1, now: Date.now(), readSpacingMs: S10_LIMITS.readSpacingMs, capturedSince: ledger.snapshot(key).localReceipts.filter((x) => x.turnEndAt >= (r1.deliveringAt ?? 0)),
      queuePending: queuePendingFor(key), sampledEnd: cv2.sampledEnd, captureCursor: cv2.cursor, escalationFinished: s ? d.escalationFinished?.(s.tmuxSession) === true : false,
    });
    const settledTrigger = () => { if (r1.source === 'momentum' || r1.source === 'stopgap') trigger(key); };
    if (decision.action === 'cancel') { if (ledger.cancel(key, r1.deliveryId, decision.why)) { s10Evidence('wake-cancelled', key, { why: decision.why }); publishReservation(key); settledTrigger(); } return; }
    if (decision.action === 'outcome-unknown') { if (ledger.settleOutcomeUnknown(key, r1.deliveryId, decision.why)) { markStallOutcomeUnknown(key, r1); s10Evidence('outcome-unknown', key); publishReservation(key); settledTrigger(); } return; }
    if (decision.action === 'held-unresolved') {
      const missing = decision.subCause === 'capture-unavailable';
      const step = repairStep(r1, { clearTried: clearTried.has(r1.deliveryId), durableQueueOn: !!d.requeue?.(), ownerMessagesMaybeInBox: true, captureUnavailable: missing });
      const request = () => {
        if (step.step === 'wait-queue-off') requestRepair(key, r1, 'queue-off', 'queue-off'); // R121
        else requestRepair(key, r1, decision.subCause, step.step);
      };
      if (!s) { request(); return; }
      if (!missing) request();
      await sessionLock.run(s.tmuxSession, async () => {
        if (missing) {
          // A long turn can outlive the server's transcript binding. Check after the last await
          // before publishing a request, spending a clear or preparing a restart.
          if (!await isIdle(s.tmuxSession)) return false;
          const current = sessionFor(key);
          const held = ledger.held(key);
          if (!current || current.tmuxSession !== s.tmuxSession || current.id !== s.id || current.startedAt !== s.startedAt
            || !held || held.deliveryId !== r1.deliveryId || held.generation !== r1.generation
            || captureView(key).sampledEnd !== null) return false;
          request();
        }
        if (step.step === 'respawn') return respawnWithRequeueLocked(key, r1, s, missing);
        if (step.step !== 'clear' || !d.sendKey) return false;
        clearTried.add(r1.deliveryId);
        // Match again immediately before sending synchronous keys under the same lock.
        const again = readInput(key, r1);
        if (again.obs !== 'present' || !again.exact) return false;
        for (let i = 0; i < Math.min(40, r1.textLines + 2); i++) d.sendKey(s.tmuxSession, 'C-u');
        s10Evidence('repair-cleared', key);
        return true;
      });
      return;
    }
    if (decision.why.startsWith('input-unknown')) s10Evidence('input-unreadable', key);
  };

  /**
   * §4.1 ownership transfer (GPT r2-2, r3-3). A binding whose replicated reservation names another owning machine, and
   * whose session now runs here, was moved or taken over. Until this machine's ownership record names it (the fence: the
   * ownership registry's epoch-bound record), every reserve is refused `reservation-unknown`. Once fenced, the replicated
   * state and any wake intent recorded minted or sent without settlement are adopted as `delivering`, and this machine's
   * own two reads decide them (a marker counts when captured after the fence).
   */
  const takeoverPass = (): void => {
    if (!active()) return; // flag off or gate closed: nothing about a moved binding is decided or written (reviewer 4)
    const r = d.union(); if (!r.complete) return;
    const seen = new Set<string>();
    for (const e of r.entries) {
      const dd = e.data as { recordType?: string; conversationKey?: string };
      if (dd.recordType !== 'delivery-reservation' || typeof dd.conversationKey !== 'string' || seen.has(dd.conversationKey)) continue;
      const key = dd.conversationKey; seen.add(key);
      const rep = replicatedReservation(r.entries, key);
      if (!rep || rep.ownerMachineId === d.machineId || !sessionFor(key)) continue;
      const local = ledger.snapshot(key);
      if (local.takeover?.fenced) continue;
      let owner: string | null = null;
      try { owner = d.ownerOf?.(key) ?? null; } catch { owner = null; } // @silent-fallback-ok: an unreadable owner is not a fence (reserves stay refused)
      if (owner !== d.machineId) { ledger.beginTakeover(key); continue; }
      const adopt: Array<{ deliveryId: string; aliases?: string[]; source: DeliverySource; episodeKey?: string | null }> = [];
      if (typeof rep.deliveryId === 'string' && typeof rep.state === 'string' && ['reserved', 'delivering', 'delivered'].includes(rep.state)) adopt.push({ deliveryId: rep.deliveryId, aliases: (rep.aliases as string[]) ?? [], source: (rep.source as DeliverySource) ?? 'momentum', episodeKey: (rep.episodeKey as string | null) ?? null });
      const ids = new Set<string>();
      for (const w of r.entries) {
        const b = (w.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown> });
        if (b.recordType === 'wake-intent' && b.conversationKey === key && typeof b.body?.id === 'string') ids.add(b.body.id);
      }
      for (const id of ids) {
        const latest = wakeIntentById(r.entries, key, id); // the newest state of each id, never an earlier revision
        if (latest && (latest.state === 'minted' || latest.state === 'sent')) adopt.push({ deliveryId: id, source: 'momentum', episodeKey: typeof latest.episodeKey === 'string' ? latest.episodeKey : null });
      }
      ledger.fence(key, adopt);
      publishReservation(key);
      s10Evidence('takeover-fenced', key, { adopted: adopt.length });
    }
  };

  let guarding = false;
  const guardPass = async (): Promise<void> => {
    if (guarding) return;
    guarding = true;
    try { takeoverPass(); } catch (err) { momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.takeover', primary: 'Fence a moved or taken-over binding before typing', fallback: 'Leave the binding unfenced (reserves refused)', reason: `takeover pass failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'No automated nudge is typed for a moved binding until the next pass fences it.' }); }
    try { for (const key of ledger.bindings()) { try { await guardOne(key); } catch (err) { momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.guard', primary: 'Read the input box and settle a held delivery', fallback: 'Leave the delivery held until the next pass', reason: `guard failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'A held nudge stays held for one more read-spacing; nothing is typed.' }, key); } } } finally { guarding = false; }
  };
  // Boot sweep: a re-queue a crash left unfinished is completed before the first guard pass decides anything.
  for (const key of ledger.bindings()) { try { completePendingRequeue(key, { boot: true }); } catch (err) { momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.requeueSweep', primary: 'Finish an owner re-queue left by a crash after a respawn', fallback: 'Retry it at the next guard pass', reason: `boot sweep failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'An owner message waits for the next guard pass to be re-queued.' }, key); } }
  const guardTimer = setInterval(() => { void guardPass(); }, S10_LIMITS.readSpacingMs);
  guardTimer.unref?.();
  const compactTimer = setInterval(() => sendLog.compact(), 6 * 3_600_000);
  compactTimer.unref?.();

  /** §4.3: the enrolled list keeps draining bindings until they settle. */
  const enrolled = (enabled: boolean, enrolledKeys: string[]) => enrolledListing({ enabled, enrolledKeys, modes: new Map(ledger.bindings().map((k) => [k, ledger.mode(k)])) });

  /** A binding's mode and held delivery for `GET /work/projects/:key/momentum`. */
  const bindingView = (key: string) => { const s = ledger.snapshot(key); return { mode: s.mode, held: s.current && !['inject-failed', 'consumed', 'cancelled', 'outcome-unknown'].includes(s.current.state) ? { source: s.current.source, state: s.current.state, heldUnresolved: s.current.heldUnresolved?.subCause ?? null } : null }; };

  /** The held delivery as the replicated read model shows it (the Chief of Staff holder's `momentum-outstanding` pre-check). */
  const heldForCos = (key: string): { deliveryId: string; aliases: string[] } | null => {
    if (!active()) return null;
    let owner: string | null = null;
    try { owner = d.ownerOf?.(key) ?? null; } catch { owner = null; } // @silent-fallback-ok: an unreadable owner reads this machine's own ledger first, as before
    // This machine's ledger answers only while it owns the session (R68: an old owner's copy never blocks the new owner).
    if (!owner || owner === d.machineId) { const own = ledger.held(key); if (own) return { deliveryId: own.deliveryId, aliases: own.aliases }; }
    const r = d.union(); if (!r.complete) return null;
    const rep = replicatedReservation(r.entries, key);
    if (rep && owner && rep.ownerMachineId !== owner) return null;
    if (!rep || rep.mode !== 's10' || typeof rep.state !== 'string' || !['reserved', 'delivering', 'delivered'].includes(rep.state)) return null;
    return { deliveryId: String(rep.deliveryId), aliases: Array.isArray(rep.aliases) ? (rep.aliases as string[]) : [] };
  };

  return {
    ledger, captureDeps, claudeStop, noteRollout, noteRolloutUnavailable, cosInject, momentumInject, stopgapExecute, stopgapRoute, alreadyWokenBacked, establishFor, enrolled, bindingView, heldForCos, sendLog,
    trigger, guardPass, publishReservation, active,
    /** This machine's own turn ends since a time: an unknown scan or a turnSeq gap (the receipt-unknown evidence, R81). */
    scanUnknownSince: (k: string, since: number): boolean => { const rows = ledger.snapshot(k).localReceipts.filter((x) => x.turnEndAt >= since); return rows.some((x) => x.scan === 'unknown') || turnSeqGap(rows); },
    /** The mesh `momentum-turn-end` handler on the lease holder: one wake pass for the key (never authority). */
    turnEnd: async (k: string) => { if (!d.holdsLease()) return { ran: false }; await d.tickOne?.(k); return { ran: true }; },
    /** §7.4: the project's stall-to-next-step measure, open-stall ages and the unanswered fraction at 30 minutes. */
    stallsFor: (k: string) => {
      const r = d.union(); if (!r.complete) return null;
      const now = Date.now();
      // Per episode (R108): parked and paused projects, the held delivery and its repair, a draining binding, and the
      // episode's own holds at Stop.
      const reasonOf = (episodeKey: string): string => {
        let parked = false; let paused = false;
        try { parked = d.cos?.isParked?.(k) === true; } catch { parked = false; } // @silent-fallback-ok: an unreadable park reads as not parked (the reason only)
        try { paused = d.cos?.isOwnerPaused?.(k) === true; } catch { paused = false; } // @silent-fallback-ok: the reason only
        if (parked) return 'parked';
        if (paused) return 'paused';
        const bv = bindingView(k);
        if (bv.mode === 'draining') return 'draining';
        if (bv.held) return (bv.held as { heldUnresolved: string | null }).heldUnresolved ? 'held-unresolved' : 'held';
        const ep = openEpisode(r.entries, k) as unknown as { episodeKey?: string; backgroundHold?: { untilMs?: number }; ownerTurnHoldUntil?: number } | null;
        if (ep && ep.episodeKey === episodeKey) {
          if (ep.backgroundHold && typeof ep.backgroundHold.untilMs === 'number' && now < ep.backgroundHold.untilMs) return 'background-hold';
          if (typeof ep.ownerTurnHoldUntil === 'number' && now < ep.ownerTurnHoldUntil) return 'owner-turn-hold';
        }
        return 'none';
      };
      return stallMeasure(stallEntries(r.entries, k), now, reasonOf);
    },
    stop: () => { clearInterval(guardTimer); clearInterval(compactTimer); unobserve(); },
  };
}

export type S10Runtime = ReturnType<typeof buildS10Runtime>;
