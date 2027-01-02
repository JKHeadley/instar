/**
 * CheckInReminderReconciler — the stateful half of the dated-commitment
 * check-in reminder (ACT-724; docs/specs/dated-commitment-reminder.md).
 *
 * One recurring pass scans the commitment store for open commitments whose
 * `checkInAt` has arrived and posts exactly one reminder each.
 *
 * WHY A SCAN AND NOT A JOB PER COMMITMENT (spec §2.1). The action's sketch said
 * "materialize one one-shot scheduler entry per dated commitment". Taken
 * literally that reproduces two of the three defects it lists: a per-commitment
 * entry needs a job file plus a manifest entry (defect (b), the two-file dance)
 * and retiring it after delivery means editing or deleting that file (defect
 * (c)). A scan has neither: coverage is a property of the scan, so there is no
 * registration step that can be skipped or race, and teardown is just the
 * commitment reaching a terminal status.
 *
 * The decision itself is pure and lives in checkInReminderCore.ts.
 */
import {
  isCheckInReminderDue,
  selectDueCommitments,
  buildCheckInReminderText,
  buildPromisedUpdateOverdueText,
  CHECK_IN_MAX_ATTEMPTS,
  type NotDueReason,
} from './checkInReminderCore.js';
import type { Commitment, CommitmentTracker } from './CommitmentTracker.js';
import { CHECK_IN_TICK_DEFAULT_INTERVAL_MS } from './CheckInReminderTicker.js';
import { isQuietReceipt } from '../messaging/NotificationSelectivityGate.js';
import { isPromisedUpdateCommitment } from './PromisedUpdateCapture.js';
import {
  pickupKey, pickupTime, recentPickups, PICKUP_LIMIT, DAY_MS,
  isLateNoticeDue,
  isUnresolvedExhaustion,
  isDueSoonNudgeDue, DUE_SOON_LEAD_MS,
  buildLateNoticeText,
  buildPromiseHandoffText,
  DEFAULT_LATE_TOPIC_COOLDOWN_MS,
  DEFAULT_MAX_LATE_TOPICS_PER_PASS,
  DEFAULT_MAX_LATE_TOPICS_PER_HOUR,
  LATE_NOTICE_MAX_ATTEMPTS,
  type LateNotDueReason,
} from './lateNoticeCore.js';

/** The send identity: per check-in row, or per late group (docs/specs/overdue-promise-follow-through.md §3.2). */
export type CheckInSendIdentity =
  | { commitmentId: string; checkInAt: string }
  | { kind: 'late'; topicId: number; rows: Array<{ origin: string | null; id: string; time: string }> };

export interface CheckInReminderDeps {
  tracker: Pick<CommitmentTracker, 'getAll' | 'mutate'>;
  /**
   * DETERMINISTIC delivery — deliberately not the LLM tone-gated path.
   *
   * A reminder must not be capable of being held by a gate that fails closed:
   * an undelivered reminder is the entire defect this feature exists to fix.
   * The text is a fixed template carrying no agent prose, so there is nothing
   * for a tone gate to judge — the safety the gate provides is not being
   * bypassed, it is not applicable.
   */
  send: (topicId: number, text: string, identity: CheckInSendIdentity) => Promise<unknown>;
  now?: () => number;
  log?: (line: string) => void;
  promiseStopHolds?: (topicId: number, createdAt: string) => boolean;
  /**
   * After a PROMISED-UPDATE reminder is delivered and stamped, hand the promise
   * back to the topic's session so the update actually gets written
   * (docs/specs/promised-update-capture.md). Absent → the reminder says only
   * that the update is late, never that a pickup is happening.
   */
  resumePromisedUpdate?: (commitment: Commitment) => void | Promise<void>;
  /**
   * Overdue-promise follow-through: hand a promise to the topic's RUNNING
   * session as a system notice (never a user message, never a spawn). Resolves
   * true only when the session took the text. Absent → no handoff, no due-soon
   * nudge; the person-facing late notice is unaffected.
   */
  handOffPromise?: (topicId: number, text: string) => Promise<boolean>;
  /** Without a Telegram adapter, only the internal pickup pass may run. */
  pickupOnly?: boolean;
  pickup?: {
    visible?: (key: string) => boolean;
    stopped?: (key: string, since: string) => boolean | 'unknown';
    inspect: (topic: number | string, held: boolean) => Promise<'none' | 'paused' | 'live' | 'unknown'>;
    manualClose: (c: Commitment) => number | null;
    start: (topic: number | string, brief: string, since: string) => Promise<{ started: boolean }>;
    intervalMs?: number;
    startBlocked: (key: string) => string | null;
    hasReceiver?: () => boolean;
    tellChief: (lines: string[], refresh?: () => string[]) => Promise<void>;
  };
  /**
   * This machine's late-notice epoch (first live pass). `read` returns null
   * before the first live pass; `writeOnce` persists it. Absent → the late
   * batch does not run (it cannot bound its backlog without an epoch).
   */
  lateEpoch?: { read: () => number | null; writeOnce: (ms: number) => number };
  pickupEpoch?: { writeOnce: (ms: number) => number };
  /** IANA zone for the times in late text; absent → machine zone. */
  timeZone?: string | null;
}

export interface CheckInReminderConfig {
  enabled: boolean;
  /** Chat practice and internal pickup are independent on the server. */
  pickupLive?: boolean;
  chatDisabled?: boolean;
  dryRun: boolean;
  /** Hard ceiling on reminders per pass — a bounded blast radius. */
  maxPerPass?: number;
  /** This machine's id; see DuePredicateInput.selfMachineId. */
  selfMachineId?: string | null;
  /** Late notice: conversations per pass / per rolling hour (agent-wide), and the per-topic cooldown. */
  maxLateTopicsPerPass?: number;
  maxLateTopicsPerHour?: number;
  lateTopicCooldownMs?: number;
}

export interface CheckInReminderPassReport {
  ran: boolean;
  dryRun: boolean;
  pickup?: { live: boolean; older: number; noReceiver: number; notDelivered: number };
  scanned: number;
  due: number;
  sent: number;
  failed: number;
  wouldSend: number;
  capped: number;
  /** Ids in this pass's batch (ids only — the soak ledger reads them). */
  dueIds: string[];
  /** Retries exhausted this pass — genuinely undelivered reminders. */
  gaveUp: number;
  skippedByReason: Partial<Record<NotDueReason, number>>;
  errors: Array<{ id: string; error: string }>;
  /** Late notices (docs/specs/overdue-promise-follow-through.md). */
  late: LatePassReport;
}

export interface LatePassReport {
  ran: boolean;
  /** Rows whose promised time passed and are owed a notice this pass or later. */
  due: number;
  /** Conversations sent a late message this pass. */
  topicsSent: number;
  /** Rows stamped as noticed this pass. */
  rowsNoticed: number;
  /** Conversations held by the per-topic cooldown or the agent-wide budget. */
  topicsHeld: number;
  /** Would-send conversations under dry-run. */
  wouldSendTopics: number;
  failed: number;
  /** Rows whose attempts ran out — undelivered late notices (also counted in gaveUp). */
  gaveUp: number;
  handoffsAccepted: number;
  handoffsNotAccepted: number;
  nudged: number;
  dueIds: string[];
  skippedByReason: Partial<Record<LateNotDueReason, number>>;
}

function emptyLateReport(): LatePassReport {
  return {
    ran: false, due: 0, topicsSent: 0, rowsNoticed: 0, topicsHeld: 0, wouldSendTopics: 0,
    failed: 0, gaveUp: 0, handoffsAccepted: 0, handoffsNotAccepted: 0, nudged: 0, dueIds: [], skippedByReason: {},
  };
}

const DEFAULT_MAX_PER_PASS = 25;

function emptyReport(over: Partial<CheckInReminderPassReport> = {}): CheckInReminderPassReport {
  return {
    ran: false,
    dryRun: false,
    scanned: 0,
    due: 0,
    sent: 0,
    failed: 0,
    wouldSend: 0,
    capped: 0,
    dueIds: [],
    gaveUp: 0,
    skippedByReason: {},
    errors: [],
    late: emptyLateReport(),
    ...over,
  };
}

// A negative alias is never a Telegram delivery address.
function isConversationPickup(c: Commitment): boolean {
  return typeof c.topicId === 'number' && c.topicId < 0 && !!c.sourceVerified
    && !!c.sourceConversationKey && (c.sourceConversationKey.startsWith('app:') || c.sourceConversationKey.startsWith('slack:'));
}

export class CheckInReminderReconciler {
  constructor(
    private readonly deps: CheckInReminderDeps,
    private readonly config: CheckInReminderConfig,
  ) {}

  /**
   * One pass. Idempotent by construction: the CAS stamp means a pass that
   * crashes midway, or two passes racing, cannot double-send.
   */
  async runPass(): Promise<CheckInReminderPassReport> {
    if (!this.config.enabled) return emptyReport({ dryRun: this.config.dryRun });

    const now = (this.deps.now ?? Date.now)();
    const all = this.deps.tracker.getAll();
    // Practice sends nothing, so it runs whole without a transport too.
    if ((this.deps.pickupOnly && !this.config.dryRun) || this.config.chatDisabled) {
      const report = emptyReport({ ran: true, dryRun: this.config.dryRun, scanned: all.length });
      await this.pickUpPromises(all as Commitment[], now, report);
      return report;
    }
    const { due: candidates, skipped } = selectDueCommitments(
      all as Array<Commitment & { id: string }>,
      now,
      this.config.selfMachineId,
    );

    // A stopped promise must not occupy a place in every bounded batch.
    const due = candidates.filter(c => !this.promiseHeld(c) && !isConversationPickup(c));
    const skippedByReason: Partial<Record<NotDueReason, number>> = {};
    for (const s of skipped) skippedByReason[s.reason] = (skippedByReason[s.reason] ?? 0) + 1;

    const cap = this.config.maxPerPass ?? DEFAULT_MAX_PER_PASS;
    const batch = due.slice(0, cap);
    const capped = Math.max(0, due.length - batch.length);
    if (capped > 0) {
      // Never silent: a bounded pass that dropped work says so, and the
      // remainder is picked up next pass (the stamp makes that safe).
      this.log(`[check-in-reminder] capped at ${cap}; ${capped} due commitment(s) deferred to the next pass`);
    }

    const report = emptyReport({
      ran: true,
      dryRun: this.config.dryRun,
      scanned: all.length,
      due: due.length,
      capped,
      dueIds: batch.map((c) => c.id),
      skippedByReason,
    });

    for (const commitment of batch) {
      if (this.config.dryRun) {
        report.wouldSend++;
        this.log(`[check-in-reminder] would remind ${commitment.id} in topic ${commitment.topicId}`);
        continue;
      }
      const ok = await this.remindOne(commitment, now, report);
      if (ok) report.sent++;
    }

    await this.handOffReopened(now, report);

    try {
      await this.runLatePass(now, report);
    } catch (err) {
      // The late batch must never take the check-in batch down with it.
      report.errors.push({ id: 'late-pass', error: String(err) });
    }

    return report;
  }

  /**
   * A promise reopened after its time: nothing goes to the person, the running session gets it,
   * once per reopen. Not accepted (no running session) means the next pass offers it again.
   */
  private async handOffReopened(nowMs: number, report: CheckInReminderPassReport): Promise<void> {
    if (!this.deps.handOffPromise || this.config.dryRun) return;
    const selfMachineId = this.config.selfMachineId;
    for (const c of this.deps.tracker.getAll() as Commitment[]) {
      if (isConversationPickup(c) || !c.reopenedAt || c.reopenHandoffFor === c.reopenedAt || this.promiseHeld(c)) continue;
      const late = isLateNoticeDue({ commitment: c, nowMs, selfMachineId, epochMs: -Infinity });
      const checkIn = isCheckInReminderDue({ commitment: c, nowMs, selfMachineId });
      const carried = [
        ...(!late.due && late.reason === 'reopened-after-time' ? ['softDeadlineAt' as const] : []),
        ...(!checkIn.due && checkIn.reason === 'reopened-after-time' ? ['checkInAt' as const] : []),
      ];
      const promisedTime = carried.length ? c[carried[0]] : undefined;
      if (!promisedTime) continue;
      try {
        const ok = await this.deps.handOffPromise(c.topicId as number, buildPromiseHandoffText({
          kind: 'reopened', id: c.id, origin: c.originMachineId ?? null, promisedTime, carried,
          agentResponse: c.agentResponse, timeZone: this.deps.timeZone,
        }));
        if (!ok) { report.late.handoffsNotAccepted++; continue; }
        report.late.handoffsAccepted++;
        await this.deps.tracker.mutate(c.id, (cur) => ({ ...cur, reopenHandoffFor: c.reopenedAt }));
      } catch (err) {
        report.errors.push({ id: c.id, error: `reopened-handoff: ${err}` });
      }
    }
  }

  // ── Late notices (docs/specs/overdue-promise-follow-through.md) ──────────

  private async pickUpPromises(all: Commitment[], now: number, report: CheckInReminderPassReport): Promise<void> {
    const pickup = this.deps.pickup;
    const live = this.config.pickupLive ?? !this.config.dryRun;
    const summary = { live, older: 0, noReceiver: 0, notDelivered: 0 };
    report.pickup = summary;
    if (!pickup || !live) return;
    const epoch = this.deps.pickupEpoch?.writeOnce(now);
    const self = this.config.selfMachineId;
    const stop = (c: Commitment, key: string) => key.startsWith('telegram:')
      ? this.deps.promiseStopHolds?.(c.topicId!, c.createdAt) ?? false
      : pickup.stopped?.(key, c.createdAt) ?? 'unknown';
    const stopped = (c: Commitment, key: string) => pickup.manualClose(c) !== null || stop(c, key) !== false;
    const queue = all.flatMap(c => {
      const due = pickupTime(c, now, self, DAY_MS, epoch === undefined ? 7 * DAY_MS : Infinity);
      if (due !== null && epoch !== undefined && due < epoch - DAY_MS) {
        summary.older++;
        return [];
      }
      return due === null || due < now - 7 * DAY_MS ? [] : [{ c, due }];
    }).sort((a, b) => a.due - b.due);
    let receiverAvailable: boolean | undefined;
    let attempts = all.reduce((n, c) => n + recentPickups(c, now).length, 0);
    const today = new Date(now).toISOString().slice(0, 10);
    const started = new Set<number | string>();
    const restricted = 'Its conversation cannot be started or named here. Look at the record.';
    const letters: Array<{ id: string; key: string | null; day: string; iso: string; reason: string }> = [];
    for (const { c, due } of queue) {
      const key = pickupKey(c);
      if (key?.startsWith('telegram:') && this.deps.pickupOnly) continue;
      const iso = new Date(due).toISOString();
      const day = iso.slice(0, 10);
      const lastLook = due <= now + (pickup.intervalMs ?? CHECK_IN_TICK_DEFAULT_INTERVAL_MS);
      const reserved = (row: Commitment) => row.promisePickups?.some(p => p.day === day);
      const previous = c.pickupLetters?.find(p => p.day === day);
      // A start or a letter to the Chief is not a handoff to the running session.
      const internal = (row: Commitment) => this.config.chatDisabled || this.config.dryRun
        || (!row.beaconEnabled && !row.softDeadlineAt && !row.checkInAt);
      const inLead = internal(c) && due <= now + DUE_SOON_LEAD_MS;
      if (previous?.sent && due <= now && (!inLead || c.dueSoonNudgeFor === iso)) continue;
      // "no receiver" says why the last letter stayed; the next one needs its real cause.
      const pending = previous && !previous.sent && previous.reason !== 'no receiver' ? previous.reason : '';
      const assess = async (key: string): Promise<string> => {
        const topic = key.startsWith('telegram:') ? c.topicId! : key;
        // A start is not yet a kept promise: once the time has passed, look again.
        if ((reserved(c) && due > now && !inLead) || started.has(topic)) return pending;
        const ended = pickup.manualClose(c);
        const hold = stop(c, key);
        const held = hold !== false;
        const state = await pickup.inspect(topic, ended !== null || held);
        const mark = state === 'live' ? null : ended;
        if ((c.pickupEndedByHand ?? null) !== mark) {
          // A newer manual close wins over this pass's snapshot.
          await this.deps.tracker.mutate(c.id, row => row.pickupEndedByHand === c.pickupEndedByHand
            ? { ...row, pickupEndedByHand: mark } : row);
        }
        if (state === 'live') {
          if (!inLead || ended !== null || held || typeof topic !== 'number') return '';
          // Inspection may have waited for another machine. Recheck before handing off.
          const current = () => this.deps.tracker.getAll().find(r => r.id === c.id && r.originMachineId === c.originMachineId);
          const eligible = (row: Commitment | undefined): row is Commitment => !!row && row.topicId === topic
            && internal(row) && pickupTime(row, now, self) === due
            && pickup.manualClose(row) === null && !this.deps.promiseStopHolds?.(topic, row.createdAt);
          if (c.dueSoonNudgeFor === iso && now - due < DAY_MS) return '';
          const row = current();
          if (!eligible(row)) return '';
          if (row.dueSoonNudgeFor !== iso && this.deps.handOffPromise) {
            try {
              const accepted = await this.deps.handOffPromise(topic, buildPromiseHandoffText({
                kind: 'pickup', id: row.id, origin: row.originMachineId, promisedTime: iso,
                agentResponse: row.agentResponse,
              }));
              if (accepted) {
                report.late.nudged++;
                await this.deps.tracker.mutate(row.id, r => eligible(r) ? { ...r, dueSoonNudgeFor: iso } : r);
              } else {
                report.late.handoffsNotAccepted++;
              }
            } catch (err) {
              report.errors.push({ id: row.id, error: `promise-handoff: ${err}` });
            }
          }
          return now - due >= DAY_MS && eligible(current())
            ? 'The promise is still open a day after it was due and its session is running.' : '';
        }
        if (reserved(c) && due > now) return pending;
        if (mark !== null) {
          return 'The session of this conversation was ended by hand. Leave it ended; the promise is still open.';
        }
        const stopReason = 'A person ended this. Leave it ended; the promise is still open.';
        if (hold === 'unknown') return 'The stop record could not be read. Leave the session closed.';
        if (held) return stopReason;
        if (state === 'paused') return 'The project is paused. Leave it paused.';
        if (state === 'unknown') return lastLook ? 'The conversation could not be located across machines.' : pending;
        if (due <= now) return pending || 'The due time has passed and no session is running.';
        if (attempts >= PICKUP_LIMIT) return 'The limit of three starts in 24 hours was reached.';
        const block = pickup.startBlocked(key);
        if (block) return lastLook ? `A start was blocked because ${block}.` : pending;

        // Recheck admission and the due date on every CAS retry.
        let won = false;
        const row = await this.deps.tracker.mutate(c.id, current => {
          won = pickupKey(current) === key && pickupTime(current, now, self) === due
            && !reserved(current) && !stopped(current, key) && !pickup.startBlocked(key);
          if (!won) return current;
          const history = (current.promisePickups ?? []).filter(p => p.day >= today || p.at > now - DAY_MS);
          return { ...current, promisePickups: [...history, { day, at: now }] };
        });
        if (!won) return pending;
        attempts++;
        if (stopped(row, key)) return stopReason;
        const brief = buildPromiseHandoffText({
          kind: 'pickup', id: row.id, origin: row.originMachineId, promisedTime: iso,
          agentResponse: row.agentResponse || row.userRequest,
        });
        try {
          if ((await pickup.start(topic, brief, row.createdAt)).started) {
            started.add(topic);
            return pending;
          }
        } catch (err) {
          report.errors.push({ id: row.id, error: `promise-start: ${err}` });
        }
        return stopped(row, key) ? stopReason : 'The session could not be started.';
      };
      try {
        const address = key && (key.startsWith('telegram:') || pickup.visible?.(key)) ? key : null;
        const cause = address ? await assess(address) : restricted;
        if (!cause || previous?.sent) continue;
        receiverAvailable ??= pickup.hasReceiver?.() ?? true;
        const reason = receiverAvailable ? cause : 'no receiver';
        if (reason !== previous?.reason) {
          await this.deps.tracker.mutate(c.id, row => {
            const cutoff = new Date(now - 7 * DAY_MS).toISOString().slice(0, 10);
            const history = (row.pickupLetters ?? []).filter(p => p.day !== day && p.day >= cutoff);
            return { ...row, pickupLetters: [...history, { day, reason, sent: false }] };
          });
        }
        letters.push({ id: c.id, key: address, day, iso, reason });
      } catch (err) {
        // @silent-fallback-ok: the error stands in this pass's report; the next pass looks again
        report.errors.push({ id: c.id, error: `promise-pickup: ${err}` });
      }
    }
    if (receiverAvailable === false) {
      summary.noReceiver = summary.notDelivered = letters.length;
      this.log(`[promise-pickup] no receiver for ${letters.length} pending promises`);
      return;
    }
    if (!letters.length) return;
    // Recheck after collection and again if locating the recipient took time.
    const render = () => letters.map(item => {
      if (item.key && !item.key.startsWith('telegram:') && !pickup.visible?.(item.key)) item.key = null;
      return item.key ? `Promise ${item.id} in ${item.key} is due at ${item.iso}. ${item.reason}`
        : `Promise ${item.id} is due at ${item.iso}. ${restricted}`;
    });
    try {
      const lines = render();
      if (letters.some(item => item.key && !item.key.startsWith('telegram:'))) await pickup.tellChief(lines, render);
      else await pickup.tellChief(lines);
    } catch (err) {
      summary.notDelivered += letters.length;
      report.errors.push({ id: 'promise-pickup', error: `${err} — ${render().join(' ')}` });
      return;
    }
    for (const { id, day } of letters) {
      try {
        await this.deps.tracker.mutate(id, row => ({
          ...row, pickupLetters: row.pickupLetters?.map(p => p.day === day ? { ...p, sent: true } : p),
        }));
      } catch (err) {
        report.errors.push({ id, error: `promise-letter: ${err}` });
      }
    }
  }

  private async runLatePass(now: number, report: CheckInReminderPassReport): Promise<void> {
    const late = report.late;
    const epochStore = this.deps.lateEpoch;
    if (!epochStore) return;
    let epochMs = epochStore.read();
    if (epochMs === null) {
      // The epoch marks the first LIVE pass. A dry-run pass never sets it, so a
      // long dry-run soak cannot move the backlog window.
      if (this.config.dryRun) epochMs = now;
      else epochMs = epochStore.writeOnce(now);
    }
    late.ran = true;
    const self = this.config.selfMachineId;
    const all = this.deps.tracker.getAll() as Commitment[];

    // 1. Unresolved exhaustion → stamp failed, count it (never a silent give-up).
    for (const c of all) {
      if (!isUnresolvedExhaustion(c)) continue;
      if (self && (c.ownerMachineId ?? c.originMachineId) !== self) continue;
      if (this.config.dryRun) continue;
      try {
        await this.deps.tracker.mutate(c.id, (r) => ({ ...r, lateNoticeFailedAt: new Date(now).toISOString() }));
        late.gaveUp++;
        report.gaveUp++;
      } catch (err) {
        report.errors.push({ id: c.id, error: `late-exhaustion-stamp: ${err}` });
      }
    }

    // 2. Due-soon nudges (session only, running sessions only).
    if (this.deps.handOffPromise && !this.config.dryRun) {
      for (const c of all) {
        if (isConversationPickup(c)) continue;
        const v = isDueSoonNudgeDue({ commitment: c, nowMs: now, selfMachineId: self });
        if (!v.due) continue;
        try {
          // Stamp FIRST: a repeated nudge is noise; a missed one is backed up by the late notice.
          await this.deps.tracker.mutate(c.id, (r) => ({ ...r, dueSoonNudgeFor: v.promisedTime }));
          const ok = await this.deps.handOffPromise(c.topicId as number, buildPromiseHandoffText({
            kind: 'due-soon', id: c.id, origin: c.originMachineId ?? null, promisedTime: v.promisedTime,
            agentResponse: c.agentResponse, timeZone: this.deps.timeZone,
          }));
          if (ok) late.nudged++;
        } catch (err) {
          report.errors.push({ id: c.id, error: `due-soon-nudge: ${err}` });
        }
      }
    }

    // The earlier, silent pickup has its own stamp. A live session keeps its ordinary nudge.
    await this.pickUpPromises(all, now, report);

    // 3. Late notices: select, group by topic, order by oldest promised time.
    const groups = new Map<number, Array<{ c: Commitment; time: string; ms: number }>>();
    for (const c of all) {
      if (isConversationPickup(c)) continue;
      const v = isLateNoticeDue({ commitment: c, nowMs: now, selfMachineId: self, epochMs });
      if (!v.due) {
        if (v.reason !== 'no-promised-time') late.skippedByReason[v.reason] = (late.skippedByReason[v.reason] ?? 0) + 1;
        continue;
      }
      late.due++;
      const g = groups.get(c.topicId as number) ?? [];
      g.push({ c, time: v.promisedTime, ms: v.promisedMs });
      groups.set(c.topicId as number, g);
    }
    if (groups.size === 0) return;

    const cooldown = this.config.lateTopicCooldownMs ?? DEFAULT_LATE_TOPIC_COOLDOWN_MS;
    const perPass = this.config.maxLateTopicsPerPass ?? DEFAULT_MAX_LATE_TOPICS_PER_PASS;
    const perHour = this.config.maxLateTopicsPerHour ?? DEFAULT_MAX_LATE_TOPICS_PER_HOUR;
    // Recent sends per topic, from the durable stamps (survives restarts; no in-memory state).
    const lastSentByTopic = new Map<number, number>();
    for (const c of all) {
      const t = Date.parse(c.lateNoticeSentAt ?? '');
      if (!Number.isFinite(t) || typeof c.topicId !== 'number') continue;
      if (self && (c.ownerMachineId ?? c.originMachineId) !== self) continue;
      if (t > (lastSentByTopic.get(c.topicId) ?? 0)) lastSentByTopic.set(c.topicId, t);
    }
    let topicsThisHour = [...lastSentByTopic.values()].filter((t) => now - t < 60 * 60_000).length;

    const ordered = [...groups.entries()]
      .map(([topicId, rows]) => ({ topicId, rows: rows.sort((a, b) => a.ms - b.ms) }))
      .sort((a, b) => a.rows[0].ms - b.rows[0].ms);

    let topicsThisPass = 0;
    for (const group of ordered) {
      const last = lastSentByTopic.get(group.topicId);
      if (last !== undefined && now - last < cooldown) { late.topicsHeld++; continue; }
      if (topicsThisPass >= perPass || topicsThisHour >= perHour) { late.topicsHeld++; continue; }
      if (this.config.dryRun) {
        late.wouldSendTopics++;
        late.dueIds.push(...group.rows.map((r) => r.c.id));
        topicsThisPass++;
        this.log(`[late-notice] would tell topic ${group.topicId} about ${group.rows.length} late promise(s)`);
        continue;
      }
      const sent = await this.noticeGroup(group.topicId, group.rows, now, report);
      if (sent) { topicsThisPass++; topicsThisHour++; }
    }
  }

  /**
   * Send, and fail when the message was held instead of delivered. A held send
   * (the notification policy filed it in the Notifications feed) resolves
   * normally with a quiet receipt; counting that as sent would stamp
   * "the user has been told" on a message the user never got (CMT-1951,
   * 2026-11-18). Throwing routes it through the same retry / give-up path as a
   * transport failure.
   */
  private async sendDelivered(topicId: number, text: string, identity: CheckInSendIdentity): Promise<void> {
    const receipt = await this.deps.send(topicId, text, identity);
    if (isQuietReceipt(receipt)) throw new Error(`held-not-delivered: the notification policy recorded it quietly (${receipt.quietId})`);
  }

  /**
   * One conversation's late rows → one message. Order: count an attempt (with
   * the predicate re-checked inside the CAS) → send once → stamp every row →
   * hand off to a running session. The handoff runs only after the stamp, so
   * its "the user has been told" is true.
   */
  private async noticeGroup(
    topicId: number,
    rows: Array<{ c: Commitment; time: string; ms: number }>,
    now: number,
    report: CheckInReminderPassReport,
  ): Promise<boolean> {
    const late = report.late;
    const self = this.config.selfMachineId;
    const kept: Array<{ c: Commitment; time: string }> = [];
    for (const r of rows) {
      let still = false;
      try {
        await this.deps.tracker.mutate(r.c.id, (cur) => {
          const v = isLateNoticeDue({ commitment: cur, nowMs: now, selfMachineId: self, epochMs: -Infinity });
          if (!v.due || v.promisedTime !== r.time) return cur;
          still = true;
          const sameTime = cur.lateAttemptsFor === r.time;
          // A new promised time gets a fresh budget: attempts AND any old failure stamp reset together.
          return { ...cur, lateAttemptsFor: r.time, lateAttempts: (sameTime ? (cur.lateAttempts ?? 0) : 0) + 1, ...(sameTime ? {} : { lateNoticeFailedAt: undefined }) };
        });
      } catch (err) {
        // @silent-fallback-ok — not silent: the error is in the pass report, and the row stays
        // eligible (no attempt was counted) so the next pass retries it.
        report.errors.push({ id: r.c.id, error: `late-attempt: ${err}` });
        continue;
      }
      if (still) kept.push({ c: this.deps.tracker.getAll().find((x) => x.id === r.c.id && x.originMachineId === r.c.originMachineId) as Commitment ?? r.c, time: r.time });
    }
    if (kept.length === 0) return false;

    const text = buildLateNoticeText(
      kept.map((k) => ({ promisedTime: k.time, agentResponse: k.c.agentResponse, userRequest: k.c.userRequest })),
      this.deps.timeZone,
    );
    const identity: CheckInSendIdentity = {
      kind: 'late',
      topicId,
      rows: kept
        .map((k) => ({ origin: k.c.originMachineId ?? null, id: k.c.id, time: k.time }))
        .sort((a, b) => (a.id + a.time).localeCompare(b.id + b.time)),
    };
    try {
      await this.sendDelivered(topicId, text, identity);
    } catch (err) {
      late.failed++;
      report.failed++;
      report.errors.push({ id: kept.map((k) => k.c.id).join(','), error: String(err) });
      for (const k of kept) {
        const attempts = k.c.lateAttemptsFor === k.time ? (k.c.lateAttempts ?? 0) : 0;
        if (attempts >= LATE_NOTICE_MAX_ATTEMPTS) {
          try {
            await this.deps.tracker.mutate(k.c.id, (cur) => ({ ...cur, lateNoticeFailedAt: new Date(now).toISOString() }));
          } catch { /* @silent-fallback-ok — the failure is in the pass report; the next pass's exhaustion sweep retries the stamp */ }
          late.gaveUp++;
          report.gaveUp++;
          this.log(`[late-notice] GIVING UP on ${k.c.id} after ${attempts} attempts — late notice UNDELIVERED`);
        }
      }
      return false;
    }

    const sentAt = new Date(now).toISOString();
    for (const k of kept) {
      try {
        await this.deps.tracker.mutate(k.c.id, (cur) => ({
          ...cur,
          lateNoticeFor: k.time,
          lateNoticeSentAt: sentAt,
          lateNoticeCount: (cur.lateNoticeCount ?? 0) + 1,
        }));
        late.rowsNoticed++;
        late.dueIds.push(k.c.id);
      } catch (err) {
        // The person HAS the notice; the next pass re-sends with the same identity (replayed).
        report.errors.push({ id: k.c.id, error: `late-sent-but-unstamped: ${err}` });
      }
    }
    late.topicsSent++;

    if (this.deps.handOffPromise) {
      for (const k of kept) {
        try {
          const ok = await this.deps.handOffPromise(topicId, buildPromiseHandoffText({
            kind: 'late', id: k.c.id, origin: k.c.originMachineId ?? null, promisedTime: k.time,
            agentResponse: k.c.agentResponse, timeZone: this.deps.timeZone,
          }));
          if (ok) {
            late.handoffsAccepted++;
            await this.deps.tracker.mutate(k.c.id, (cur) => ({ ...cur, lateHandoffFor: k.time })).catch(() => { /* @silent-fallback-ok — bookkeeping only; the session already has the text */ });
          } else {
            late.handoffsNotAccepted++;
          }
        } catch (err) {
          late.handoffsNotAccepted++;
          report.errors.push({ id: k.c.id, error: `late-handoff: ${err}` });
        }
      }
    }
    return true;
  }

  private promiseHeld(c: Commitment): boolean {
    return typeof c.topicId === 'number' && isPromisedUpdateCommitment(c)
      && this.deps.promiseStopHolds?.(c.topicId, c.createdAt) === true;
  }

  /**
   * SEND FIRST, then stamp — and the reverse is a trap worth naming.
   *
   * The earlier draft stamped before sending, reasoning that a duplicate cannot
   * be recalled while a miss is recoverable. That reasoning was wrong in a
   * specific and familiar way: it made ZERO deliveries a *designed* outcome. A
   * failed send left the commitment marked `checkInReminderSentAt` — a field
   * asserting a delivery that never happened — and permanently ineligible. The
   * feature whose purpose is that promises are not silently dropped would have
   * silently dropped them. (External review, 2026-07-25.)
   *
   * Sending first restores at-least-once. The duplicate it risks — a crash
   * between send and stamp — is absorbed by the relay's existing content dedup
   * (identical text to the same topic inside its window), so the platform
   * already solves the problem the wrong ordering was invented to solve.
   *
   * Attempts are counted and bounded: a transient failure gets another pass, a
   * permanently broken transport is given up on LOUDLY via
   * `checkInReminderFailedAt` rather than retried forever.
   */
  private async remindOne(
    commitment: Commitment,
    now: number,
    report: CheckInReminderPassReport,
  ): Promise<boolean> {
    const topicId = commitment.topicId;
    if (typeof topicId !== 'number') return false; // excluded by the predicate; belt-and-braces

    if (this.promiseHeld(commitment)) return false; // A previous send may have awaited delivery.
    const promisedUpdate = isPromisedUpdateCommitment(commitment);
    const text = promisedUpdate
      ? buildPromisedUpdateOverdueText({
        userRequest: commitment.userRequest ?? '',
        agentResponse: commitment.agentResponse ?? '',
        resuming: !!this.deps.resumePromisedUpdate,
      })
      : buildCheckInReminderText({
        userRequest: commitment.userRequest ?? '',
        checkInAt: commitment.checkInAt ?? '',
      });

    // Count the attempt BEFORE trying. If the process dies mid-send, the
    // attempt is still on record, so a crash-loop cannot buy infinite retries.
    try {
      await this.deps.tracker.mutate(commitment.id, (c) => ({
        ...c,
        checkInReminderAttempts: (c.checkInReminderAttempts ?? 0) + 1,
      }));
    } catch (err) {
      report.errors.push({ id: commitment.id, error: String(err) });
      return false;
    }

    try {
      await this.sendDelivered(topicId, text, { commitmentId: commitment.id, checkInAt: commitment.checkInAt! });
    } catch (err) {
      report.failed++;
      report.errors.push({ id: commitment.id, error: String(err) });
      const attempts = (commitment.checkInReminderAttempts ?? 0) + 1;
      if (attempts >= CHECK_IN_MAX_ATTEMPTS) {
        // Give up loudly — record the undelivered fact rather than a "sent".
        try {
          await this.deps.tracker.mutate(commitment.id, (c) => ({
            ...c,
            checkInReminderFailedAt: new Date(now).toISOString(),
          }));
        } catch {
          // @silent-fallback-ok — the failure is already in the pass report;
          // failing to annotate must not strand the remaining due commitments.
        }
        this.log(
          `[check-in-reminder] GIVING UP on ${commitment.id} after ${attempts} attempts — reminder UNDELIVERED`,
        );
        report.gaveUp++;
      }
      return false;
    }

    // Delivered. Only now does the stamp go on, so it never lies.
    try {
      await this.deps.tracker.mutate(commitment.id, (c) => ({
        ...c,
        checkInReminderSentAt: new Date(now).toISOString(),
      }));
    } catch (err) {
      // The user HAS the reminder; only the bookkeeping failed. Report it, and
      // let the next pass re-send — the relay's content dedup absorbs that.
      // The handoff waits for that pass too: it runs only after a stamp, so a
      // re-send can never hand the same promise to the session twice.
      report.errors.push({ id: commitment.id, error: `sent-but-unstamped: ${err}` });
      return true;
    }
    if (promisedUpdate && this.deps.resumePromisedUpdate && !this.promiseHeld(commitment)) {
      try {
        await this.deps.resumePromisedUpdate(commitment);
      } catch (err) {
        // The user already has the honest line; a failed handoff is logged and
        // reported, never retried as a second reminder.
        report.errors.push({ id: commitment.id, error: `resume-handoff-failed: ${err}` });
        this.log(`[check-in-reminder] could not hand ${commitment.id} back to topic ${topicId}: ${err}`);
      }
    }
    return true;
  }

  private log(line: string): void {
    (this.deps.log ?? console.log)(line);
  }
}
