/**
 * The dated maturation record of the Chief of Staff (docs/specs/chief-of-staff-topic.md, Maturation plan).
 * Pure: counts from the store's records and decides `incomplete` or `fail`. It never decides `pass`: who started a
 * run and what the owner found wrong are kept nowhere, and what is not known may not pass.
 */
import { isUnreadCheck, latestPerKey, OWNER_WORD_EVENTS, type UnionEntry } from './ChiefOfStaffStore.js';

const DAY_MS = 86_400_000;
export const GRADUATION_AFTER_DAYS = 14;
const PROGRESS_SHARE_MIN = 0.8;
/** A check comes a little after its cadence, never exactly on it. */
const CADENCE_SLACK = 1.25;

export interface GraduationMeasure {
  decision: 'incomplete' | 'fail';
  metrics: {
    since: string;
    days: number;
    chiefRestarts: { attempts: number; started: number; withoutReceipt: number; followedByProgress: number; noProgress: number; noLaterCheck: number };
    selfClosed: { closed: number; reopened: number };
    ownerRestarts: 'not-recorded';
    ownerFoundFaults: 'not-recorded';
    /** Shown beside the result, never part of it. */
    ordinaryChecks: { fresh: number; repeats: number; cannotTell: number; cannotTellRepeats: number };
  };
}

const ms = (v: unknown): number => (typeof v === 'string' ? Date.parse(v) : NaN);

export interface GraduationRecord { date: string; decision: string; metrics: Record<string, unknown> }
/** The one record already written, by any machine. */
export function findGraduation(entries: UnionEntry[]): GraduationRecord | null {
  for (const { data: d } of latestPerKey(entries).values()) {
    if (d.recordType === 'graduation') return { date: String(d.date), decision: String(d.decision), metrics: d.metrics as Record<string, unknown> };
  }
  return null;
}

/** Null until the first confirmed project is 14 days old. */
export function measureGraduation(entries: UnionEntry[], now: number): GraduationMeasure | null {
  const rows = [...latestPerKey(entries).values()].map((e) => e.data);
  // Every put of a binding, not only its newest: a later edit must not make the project look young.
  const confirmed = entries.filter((e) => e.data.recordType === 'binding').map((e) => ms(e.data.confirmedAt)).filter(Number.isFinite);
  if (confirmed.length === 0) return null;
  const since = confirmed.reduce((a, b) => Math.min(a, b));
  if (now - since < GRADUATION_AFTER_DAYS * DAY_MS) return null;

  const cadence = new Map<string, number>();
  const checks = new Map<string, Array<{ at: number; progress: boolean }>>();
  const lifecycle: Array<{ key: string; at: number; event: string; by: string }> = [];
  const startedAt = new Map<string, number>();
  const ordinary = { fresh: 0, repeats: 0, cannotTell: 0, cannotTellRepeats: 0 };
  for (const d of rows) {
    const key = String(d.conversationKey);
    if (d.recordType === 'binding') cadence.set(key, Number(d.checkCadenceHours) * 3_600_000);
    else if (d.recordType === 'outcome' && d.transition === 'started') startedAt.set(String(d.intentKey), ms(d.at));
    else if (d.recordType === 'binding-lifecycle') {
      const event = String(d.event);
      lifecycle.push({ key, at: ms(d.at), event: (OWNER_WORD_EVENTS as Record<string, string>)[event] ?? event, by: String(d.by) });
    } else if (d.recordType === 'check-event' && !isUnreadCheck(d)) {
      checks.set(key, [...(checks.get(key) ?? []), { at: ms(d.at), progress: d.progressSeen === true }]);
      const repeat = d.note === 'no new evidence';
      if (repeat) ordinary.repeats++; else ordinary.fresh++;
      if (d.verdict === 'unknown') { if (repeat) ordinary.cannotTellRepeats++; else ordinary.cannotTell++; }
    }
  }

  const r = { attempts: 0, started: 0, withoutReceipt: 0, followedByProgress: 0, noProgress: 0, noLaterCheck: 0 };
  for (const [recordKey, e] of latestPerKey(entries)) {
    const d = e.data;
    if (d.recordType !== 'intent' || (d.action !== 'restart-inject' && d.action !== 'restart-run' && d.action !== 'redirect')) continue;
    r.attempts++;
    const at = startedAt.get(recordKey);
    if (at === undefined) { r.withoutReceipt++; continue; }
    r.started++;
    const key = String(d.conversationKey);
    const until = at + (cadence.get(key) || DAY_MS) * CADENCE_SLACK;
    const later = (checks.get(key) ?? []).filter((c) => c.at > at && c.at <= until);
    if (later.some((c) => c.progress)) r.followedByProgress++;
    else if (later.length > 0) r.noProgress++;
    else r.noLaterCheck++;
  }

  const selfClosed = { closed: 0, reopened: 0 };
  lifecycle.sort((a, b) => a.at - b.at);
  lifecycle.forEach((ev, i) => {
    if (ev.event !== 'closed' || ev.by !== 'chief-of-staff') return;
    selfClosed.closed++;
    const next = lifecycle.slice(i + 1).find((n) => n.key === ev.key && (n.event === 'closed' || n.event === 'reopened'));
    if (next?.event === 'reopened') selfClosed.reopened++;
  });

  const judged = r.followedByProgress + r.noProgress;
  const fail = selfClosed.reopened > 0 || (judged > 0 && r.followedByProgress / judged < PROGRESS_SHARE_MIN);
  return {
    decision: fail ? 'fail' : 'incomplete',
    metrics: {
      since: new Date(since).toISOString(), days: Math.floor((now - since) / DAY_MS),
      chiefRestarts: r, selfClosed, ownerRestarts: 'not-recorded', ownerFoundFaults: 'not-recorded', ordinaryChecks: ordinary,
    },
  };
}
