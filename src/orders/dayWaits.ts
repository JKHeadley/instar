import type { Commitment } from '../monitoring/CommitmentTracker.js';
import type { CardFold } from '../core/WorkCardStore.js';
import type { OrderEvent } from './orderModel.js';

const kinds = ['run', 'person', 'landing', 'installation', 'outside'] as const;
type Kind = typeof kinds[number];
export type Wait = { kind: Kind; what: string; ref?: string } | { kind: 'none' };
export type Day = { at: string; answeredAt?: string; from?: string; to: string; waitsFor?: Wait; asked?: boolean; minutes?: number };
type Observation = { source: string; end: string | null };
export type Finding = { id: string; result: 'endedDuring' | 'endedAfterMove' | 'notReal' | 'noLink' | 'notReadable'; observed?: Observation };
export type Entry = Day & { id: string; field?: string; closedAt?: string; finding?: Finding;
  /** The deadline was taken away without a new one: what ends later did not hold it. */
  withdrawnAt?: string };

export function namedWait(raw: unknown, clean = (x: string) => x.trim()): Wait | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { kind, what, ref } = raw as Record<string, unknown>;
  if (kind === 'none') return { kind };
  if (!kinds.includes(kind as Kind) || typeof what !== 'string') return;
  const label = clean(what).trim().slice(0, 200);
  if (!label) return;
  const link = typeof ref === 'string' && ref.length <= 200 ? clean(ref).trim() : '';
  return { kind: kind as Kind, what: label, ...(link ? { ref: link } : {}) };
}

export function decision(at: string, to: string, from: string | undefined, wait: Wait | undefined,
  estimate: unknown, quiet = false): Day {
  const minutes = typeof estimate === 'number' && Number.isSafeInteger(estimate) && estimate > 0 ? estimate : undefined;
  const lead = Date.parse(to) - Date.parse(at);
  const later = from ? Date.parse(to) > Date.parse(from) : false;
  // A lead of more than twice the stated effort is clearly longer than the estimate.
  const ask = !quiet && !wait && (from ? later : lead > 86400000 || !!minutes && lead > minutes * 2 * 60_000);
  return { at, to, ...(from ? { from } : {}), ...(wait ? { waitsFor: wait } : {}),
    ...(minutes ? { minutes } : {}), ...(ask ? { asked: true } : {}) };
}

export function question(day?: Day): { farDay?: string } {
  if (!day?.asked) return {};
  const prefix = Date.parse(day.to) - Date.parse(day.at) > 86400000 ? 'This day is more than 24 hours ahead. ' : '';
  return { farDay: prefix + 'What does it wait for? If nothing, start now and give an earlier day.' };
}

export function orderDays(history: OrderEvent[]): Entry[] {
  const days: Entry[] = history.flatMap(e => e.day ? [{ ...e.day, id: e.eventId }] : [])
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const index = new Map(days.map(d => [d.id, d]));
  for (const e of history) {
    const day = e.waitDayId && index.get(e.waitDayId);
    if (!day || day.waitsFor || Date.parse(e.at) < Date.parse(day.at)) continue;
    if (e.askedForWait) day.asked = true;
    if (e.waitAnswer) {
      day.waitsFor = e.waitAnswer;
      day.answeredAt = e.at;
    }
  }
  return days;
}

const fields = ['nextUpdateDueAt', 'softDeadlineAt', 'hardDeadlineAt', 'checkInAt'] as const;
export function promiseDays(before: Commitment | undefined, after: Partial<Commitment>, input: Record<string, unknown>, at: string): { days?: Entry[] } {
  if (after.order || before?.status === 'delivered') return {};
  const days = [...(before?.days ?? [])];
  const wait = namedWait(input.waitsFor);
  const dates = fields.filter(key => typeof input[key] === 'string' && typeof after[key] === 'string' &&
    Number.isFinite(Date.parse(after[key]!))).sort((a, b) => Date.parse(after[a]!) - Date.parse(after[b]!));
  const changes = dates.filter(key => Date.parse(after[key]!) !== Date.parse(before?.[key] ?? '') &&
    (!before?.[key] || key === 'softDeadlineAt' || key === 'hardDeadlineAt'));
  let withdrawn = false;
  for (const field of fields) {
    if (input[field] !== null || !before?.[field]) continue;
    const last = days.map(d => d.field).lastIndexOf(field);
    if (last < 0 || days[last].withdrawnAt) continue;
    days[last] = { ...days[last], withdrawnAt: at };
    withdrawn = true;
  }
  const same = withdrawn ? { days } : {};
  if (!changes.length) {
    if (!wait) return same;
    // The answer belongs to the date that drew the question, then to the first work deadline.
    const open = (key: string) => {
      const d = days[days.map(x => x.field).lastIndexOf(key)];
      return !!d?.asked && !d.waitsFor && Date.parse(d.to) === Date.parse(after[key as typeof fields[number]]!);
    };
    const field = dates.find(open) ?? dates.find(k => k === 'softDeadlineAt' || k === 'hardDeadlineAt') ?? dates[0];
    if (!field || Date.parse(before?.[field] ?? '') !== Date.parse(after[field]!)) return same;
    for (let i = days.length - 1; i >= 0; i--) {
      const d = days[i];
      if (d.field !== field) continue;
      if (d.waitsFor || Date.parse(after[field]!) !== Date.parse(d.to)) return same;
      days[i] = { ...d, waitsFor: wait, answeredAt: at };
      return { days };
    }
    return same;
  }
  // A single explanation belongs to one work deadline, ahead of any check-in.
  const target = changes.find(k => k === 'softDeadlineAt' || k === 'hardDeadlineAt') ?? changes[0];
  let asked = false;
  for (const field of changes) {
    const to = after[field]!;
    const from = before?.[field] ?? undefined;
    const quiet = asked || !!wait || after.owner === 'user' || (after.blockedOn ?? 'none') !== 'none' ||
      days.some(d => d.asked && Date.parse(d.to) === Date.parse(to));
    const day = decision(at, to, from, field === target ? wait : undefined,
      input.estimateMinutes ?? before?.estimateMinutes ?? days[0]?.minutes, quiet);
    days.push({ ...day, field, id: field + ':' + days.length });
    asked ||= !!day.asked;
  }
  return { days };
}

export function promiseQuestion(before: Commitment | undefined, after: Commitment) {
  return question(after.days?.slice(before?.days?.length ?? 0).find(d => d.asked));
}

export function cardObservation(card?: CardFold | null): Observation | undefined {
  if (!card?.created || !card.createdAt || card.redacted || card.unknown.length || card.reopens.length ||
      card.archives.length || card.doneByAgentOwnEvidence) return;
  if (!card.done) return { source: card.cardId, end: null };
  const tap = card.taps.find(t => t.action === 'confirm-done' && t.by.kind === 'person' &&
    t.claimId === card.currentClaim?.id && t.materialHash === card.materialHash);
  if (tap) return { source: card.cardId + ':' + tap.id, end: tap.at };
}

export type Reader = (ref: string) => Observation | undefined;
export function judge(days: Entry[], closed: string, read: Reader, complete = true): Finding[] {
  const next = new Map<string | undefined, string>();
  const stops = new Array<string>(days.length);
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i];
    stops[i] = day.withdrawnAt ?? next.get(day.field) ?? closed;
    next.set(day.field, day.at);
  }
  return days.flatMap<Finding>((day, i) => {
    const wait = day.waitsFor;
    if (!wait || wait.kind === 'none' || day.finding) return [];
    const unknown: Finding = { id: day.id, result: wait.ref ? 'notReadable' : 'noLink' };
    const start = Date.parse(day.answeredAt ?? day.at);
    const until = Date.parse(stops[i]);
    if (!complete || !wait.ref || !(start <= until && until <= Date.parse(closed))) return [unknown];
    try {
      const observed = read(wait.ref);
      if (!observed || (observed.source !== wait.ref && !observed.source.startsWith(wait.ref + ':')) ||
          (observed.end !== null && !Number.isFinite(Date.parse(observed.end)))) return [unknown];
      const end = observed.end === null ? Infinity : Date.parse(observed.end);
      return [{ id: day.id, observed, result: end < start || end > Date.parse(closed) ? 'notReal' :
        end > until ? 'endedAfterMove' : 'endedDuring' }];
    } catch {
      // @silent-fallback-ok — count the failed lookup permanently as unknown.
      return [unknown];
    }
  });
}

export function peerFindings(raw: unknown): Finding[] {
  if (!Array.isArray(raw)) return [];
  const out: Finding[] = [];
  for (const f of raw.slice(0, 200)) {
    if (typeof f?.id !== 'string' || f.id.length > 200) continue;
    const o = f.observed;
    if (f.result === 'noLink' || f.result === 'notReadable') out.push({ id: f.id, result: f.result });
    else if ((f.result === 'endedDuring' || f.result === 'endedAfterMove' || f.result === 'notReal') && typeof o?.source === 'string' && o.source.length <= 400 &&
        (o.end === null && f.result === 'notReal' || typeof o.end === 'string' && o.end.length <= 40 && Number.isFinite(Date.parse(o.end)))) {
      out.push({ id: f.id, result: f.result, observed: { source: o.source, end: o.end } });
    }
  }
  return out;
}

export function summarizeWaits(days: Entry[]) {
  const byKind = Object.fromEntries(kinds.map(kind => [kind, {
    named: 0, endedDuring: 0, endedAfterMove: 0, notReal: 0, unknown: 0, noLink: 0, notReadable: 0,
    moves: 0, afterEndMinutes: 'too few' as number | 'too few',
  }]));
  const delays = new Map<Kind, number[]>();
  let missing = 0, notAsked = 0, chosen = 0, moves = 0, missingMoves = 0, notAskedMoves = 0, chosenMoves = 0;
  for (const d of days) {
    if (d.from) moves++;
    if (!d.waitsFor) {
      if (d.asked) { missing++; if (d.from) missingMoves++; }
      else { notAsked++; if (d.from) notAskedMoves++; }
      continue;
    }
    const kind = d.waitsFor.kind;
    if (kind === 'none') { chosen++; if (d.from) chosenMoves++; continue; }
    const group = byKind[kind];
    group.named++;
    if (d.from) group.moves++;
    const result = d.finding?.result ?? (d.waitsFor.ref ? 'notReadable' : 'noLink');
    group[result]++;
    if (result === 'noLink' || result === 'notReadable') group.unknown++;
    const end = d.finding?.observed?.end;
    if ((result === 'endedDuring' || result === 'endedAfterMove') && end && d.closedAt) {
      const gap = Date.parse(d.closedAt) - Date.parse(end);
      const sample = delays.get(kind) ?? [];
      if (gap >= 0) sample.push(gap / 60_000);
      delays.set(kind, sample);
    }
  }
  for (const [kind, sample] of delays) {
    if (sample.length < 10) continue;
    sample.sort((a, b) => a - b);
    const mid = Math.floor(sample.length / 2);
    byKind[kind].afterEndMinutes = (sample[mid] + sample[Math.floor((sample.length - 1) / 2)]) / 2;
  }
  return { byKind, missing, notAsked, chosen, moves, missingMoves, notAskedMoves, chosenMoves,
    measure: 'the linked event ended between giving the day and its next change or the delivery; this does not show that the work stood still' };
}

/** Pass only the worker's own completed decisions. */
export function recentWaits(days: Entry[], limit = 20) {
  const named = days.filter(d => d.waitsFor && d.waitsFor.kind !== 'none')
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
  return { named: named.length, ended: named.filter(d => d.finding?.result === 'endedDuring' || d.finding?.result === 'endedAfterMove').length };
}
