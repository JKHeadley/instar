import type { Commitment } from '../monitoring/CommitmentTracker.js';
import { neverGivenAsOrder, orderRun, validEstimate, workerProgress, type DeliveryTiming, type OrderBlock, type OrderRun, type OrderView } from './orderModel.js';

type Pair = { minutes: number; estimate: number };

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

function summary(pairs: Pair[]) {
  const count = pairs.length;
  if (count < 10) return { count, status: 'too few' };
  return {
    count, status: 'measured',
    medianElapsedMinutes: median(pairs.map(p => p.minutes)),
    medianEstimateMinutes: median(pairs.map(p => p.estimate)),
    medianRatio: median(pairs.map(p => p.minutes / p.estimate)),
  };
}

function clocks() {
  return { calendar: [] as number[], observed: [] as number[], shared: [] as number[], gaps: [] as number[],
    unknownCalendar: 0, unknownActivity: 0, reasons: new Map<string, number>(),
    counted: [] as number[], countedReasons: new Map<string, number>(),
    early: [] as Pair[], late: [] as Pair[], unknown: [] as Pair[], unspecified: [] as Pair[],
    missing: { early: 0, late: 0, unknown: 0, unspecified: 0 } };
}

type Clocks = ReturnType<typeof clocks>;

function collect(c: Clocks, t?: DeliveryTiming, estimate?: number, kind?: string) {
  const group = kind === 'work' ? t?.estimateTiming ?? 'unknown' : 'unspecified';
  if (typeof t?.countedOnceMinutes === 'number') {
    c.counted.push(t.countedOnceMinutes);
    if (validEstimate(estimate)) c[group].push({ minutes: t.countedOnceMinutes, estimate });
  } else {
    const reason = t?.countedCoverage ?? 'not recorded';
    c.countedReasons.set(reason, (c.countedReasons.get(reason) ?? 0) + 1);
    if (validEstimate(estimate)) c.missing[group]++;
  }
  if (typeof t?.calendarMinutes === 'number') c.calendar.push(t.calendarMinutes);
  else c.unknownCalendar++;
  if (typeof t?.observedMinutes !== 'number' || typeof t.calendarMinutes !== 'number' || t.calendarMinutes <= 0) {
    c.unknownActivity++;
    const reason = t?.coverage ?? 'not recorded';
    c.reasons.set(reason, (c.reasons.get(reason) ?? 0) + 1);
  } else if (t.sharedWith) c.shared.push(t.observedMinutes);
  else {
    c.observed.push(t.observedMinutes);
    c.gaps.push(1 - t.observedMinutes / t.calendarMinutes);
  }
}

function describeClocks(c: Clocks) {
  const values = (series: number[]) => series.length < 10 ? { count: series.length, status: 'too few' }
    : { count: series.length, status: 'measured', median: median(series) };
  const ratio = (pairs: Pair[]) => values(pairs.map(p => p.minutes / p.estimate));
  return {
    calendarMinutes: values(c.calendar), unknownCalendar: c.unknownCalendar,
    observedMinutes: values(c.observed), sharedUpperBoundMinutes: values(c.shared),
    observedGapShare: values(c.gaps), unknownActivity: c.unknownActivity, unknownReasons: Object.fromEntries(c.reasons),
    countedOnceMinutes: values(c.counted), countedUnknownReasons: Object.fromEntries(c.countedReasons),
    countedOnceToEstimate: { early: ratio(c.early), late: ratio(c.late), unknown: ratio(c.unknown),
      unspecified: ratio(c.unspecified), missingActivity: c.missing },
  };
}

function bucket(run: OrderRun) {
  return { ...run, times: clocks(), handedIn: 0, lateOnly: 0, unknownReceipt: 0, fromReceipt: [] as number[],
    beforeDelivery: 0, informed: 0, laterEstimates: 0, atDelivery: 0, calendarPairs: [] as Pair[], delivered: 0, noStart: 0, startUnreadable: 0, closerUnknown: 0, measured: 0, unknownDuration: 0, noEstimate: 0,
    elapsed: [] as number[], otherCloser: 0, modelChanged: 0, runChanged: 0, unknownRun: 0, estimateAtStart: [] as Pair[], estimateAfterStart: [] as Pair[] };
}

/** One row per merged order. A delivery stamp can label coverage but cannot supply a missing start. */
export function compareOrders(orders: Array<{ block: OrderBlock; view: OrderView }>,
  promises: ReadonlyArray<{ timing?: DeliveryTiming; estimateMinutes?: number; estimateKind?: string }> = []) {
  const promiseTimes = clocks();
  for (const p of promises) {
    collect(promiseTimes, p.timing, p.estimateMinutes, p.estimateKind);
  }
  const groups = new Map<string, ReturnType<typeof bucket>>();
  let delivered = 0;
  for (const { block, view } of orders) {
    const end = view.closingEvent;
    if (end?.kind !== 'deliver' || neverGivenAsOrder(block)) continue;
    delivered++;
    const { start, late, startUnreadable, handedIn, estimates } = workerProgress(block);
    const run = orderRun(start ? start.run : end.run);
    const finish = orderRun(end.run);
    const key = JSON.stringify(run);
    const group = groups.get(key) ?? bucket(run);
    groups.set(key, group);
    group.delivered++;
    const own = end.actor.conversationKey === view.assigneeKey;
    collect(group.times, end.timing, own ? estimates[0]?.estimateMinutes : undefined, estimates[0]?.estimateKind);
    if (startUnreadable) group.startUnreadable++;
    else if (!start) group.noStart++;
    const elapsed = start ? Date.parse(end.at) - Date.parse(start.at) : NaN;
    const measured = Number.isFinite(elapsed) && elapsed >= 0;
    if (measured) group.measured++;
    else group.unknownDuration++;
    const sinceReceipt = handedIn ? Date.parse(end.at) - Date.parse(handedIn.at) : NaN;
    if (sinceReceipt >= 0) {
      group.handedIn++;
      group.fromReceipt.push(sinceReceipt / 60_000);
    } else group.unknownReceipt++;
    const first = estimates[0];
    const atDelivery = validEstimate(end.estimateMinutes) && end.actor.conversationKey === view.assigneeKey;
    if (atDelivery) group.atDelivery++;
    if (first) {
      group.beforeDelivery++;
      if (first.informed) group.informed++;
      group.laterEstimates += estimates.length - 1 + Number(atDelivery);
      const calendar = (Date.parse(end.at) - Date.parse(block.createdAt)) / 60_000;
      if (calendar >= 0 && validEstimate(first.estimateMinutes)) group.calendarPairs.push({ minutes: calendar, estimate: first.estimateMinutes });
    } else if (atDelivery) group.lateOnly++;
    else group.noEstimate++;
    const estimate = first === start || first === late ? first?.estimateMinutes : undefined;
    const stamps = [run, finish];
    if (late) stamps.push(orderRun(late.run));
    const unknown = !start || stamps.some(s => Object.values(s).includes('unknown'));
    if (unknown) group.unknownRun++;
    const differs = (field: keyof OrderRun) =>
      new Set(stamps.map(s => s[field]).filter(v => v !== 'unknown')).size > 1;
    const changed = differs('model');
    if (changed) group.modelChanged++;
    const moved = differs('framework') || differs('runType');
    if (moved) group.runChanged++;
    if (!end.actor.conversationKey) group.closerUnknown++;
    else if (end.actor.conversationKey !== view.assigneeKey) group.otherCloser++;
    if (!measured || unknown || moved || changed || end.actor.conversationKey !== view.assigneeKey) continue;
    group.elapsed.push(elapsed / 60_000);
    if (!validEstimate(estimate)) continue;
    const pairs = start?.estimateMinutes !== undefined ? group.estimateAtStart : group.estimateAfterStart;
    pairs.push({ minutes: elapsed / 60_000, estimate });
  }
  return {
    measure: 'elapsed minutes from recorded worker start to delivery, including waits. The model is the recorded session label. Aliases stay separate.',
    timingMethod: 'Calendar runs from creation to delivery. Observed activity joins requests up to five minutes apart per session and merges overlaps. A gap has no known cause. Counted-once minutes start at the latest of creation, receipt and the previous local delivery in this conversation. Their median describes many pieces. When several were open, one piece can include work on another. Early means at most five observed minutes before the first estimate.',
    localPromises: { delivered: promises.length, ...describeClocks(promiseTimes) },
    delivered,
    groups: Array.from(groups.values(), ({ estimateAtStart, estimateAfterStart, elapsed, times, fromReceipt, calendarPairs, ...counts }) =>
      ({ ...counts, ...describeClocks(times), handedInToDelivery: duration(fromReceipt), calendarAgainstFirst: summary(calendarPairs), elapsed: elapsed.length < 10 ? { count: elapsed.length, status: 'too few' }
        : { count: elapsed.length, status: 'measured', medianElapsedMinutes: median(elapsed) },
        estimateAtStart: summary(estimateAtStart), estimateAfterStart: summary(estimateAfterStart) })),
  };
}

function duration(values: number[]) {
  return values.length < 10 ? { count: values.length, status: 'too few' }
    : { count: values.length, status: 'measured', medianElapsedMinutes: median(values) };
}

export function comparePromises(rows: Commitment[]) {
  const elapsed: number[] = [], pairs: Pair[] = [];
  let delivered = 0, noEstimate = 0, laterEstimates = 0, informed = 0;
  for (const c of rows) {
    if (c.order || c.status !== 'delivered') continue;
    delivered++;
    const minutes = (Date.parse(c.resolvedAt ?? '') - Date.parse(c.createdAt)) / 60_000;
    if (minutes >= 0) elapsed.push(minutes);
    laterEstimates += c.lateEstimateCount ?? 0;
    if (!validEstimate(c.estimateMinutes)) { noEstimate++; continue; }
    if (c.estimateInformed) informed++;
    if (minutes >= 0 && c.estimateAt === c.createdAt) pairs.push({ minutes, estimate: c.estimateMinutes });
  }
  return { measure: 'calendar minutes from promise creation to delivery on this store', delivered,
    unknownDuration: delivered - elapsed.length, noEstimate, informed, laterEstimates,
    elapsed: duration(elapsed), estimateAtCreation: summary(pairs) };
}

type HistoryRow = { block: OrderBlock; view: OrderView };
type Sample = { ratio?: number; overlap?: boolean; minutes: number; delay: number; kind: string; run: OrderRun };

/** Index once per snapshot. The returned lookup never walks unrelated orders. */
export function calendarHistory(orders: HistoryRow[], now: number) {
  const index = new Map<string, Sample[]>();
  function add(key: string, sample: Sample) {
    const rows = index.get(key) ?? [];
    rows.push(sample);
    index.set(key, rows);
  }
  for (const { block, view } of orders) {
    const end = view.closingEvent;
    if (end?.kind !== 'deliver' || neverGivenAsOrder(block)) continue;
    const at = Date.parse(end.at);
    const minutes = (at - Date.parse(block.createdAt)) / 60_000;
    const delay = (at - Date.parse(block.dueAt)) / 60_000;
    if (!(at <= now && at >= now - 30 * 86_400_000 && minutes >= 0 && Number.isFinite(delay))) continue;
    const { start, estimates, handedIn } = workerProgress(block);
    const first = estimates[0];
    const run = orderRun(start?.run ?? first?.run ?? handedIn?.run ??
      (end.actor.conversationKey === view.assigneeKey ? end.run : undefined));
    const ratio = end.actor.conversationKey === view.assigneeKey && first?.estimateKind === 'work' &&
      validEstimate(first.estimateMinutes) && end.timing?.estimateTiming === 'early' && typeof end.timing.countedOnceMinutes === 'number'
      ? end.timing.countedOnceMinutes / first.estimateMinutes : undefined;
    const overlap = !!end.timing && (end.timing.coverage !== 'observed' || end.timing.sharedWith > 0);
    const sample = { minutes, delay, kind: block.kind, run, ratio, overlap };
    add(view.assigneeKey, sample);
    if (run.framework !== 'unknown') add('framework:' + run.framework, sample);
  }
  const lines = new Map<string, string>();
  return (key: string, kind?: string, run = orderRun(undefined)) => {
    const id = JSON.stringify([key, kind, run]);
    const cached = lines.get(id);
    if (cached) return cached;
    const own = index.get(key) ?? [];
    const labels = [kind, run.runType, run.model, run.framework].filter(v => v && v !== 'unknown');
    const comparable = own.filter(s => (!kind || s.kind === kind) &&
      (run.runType === 'unknown' || run.runType === s.run.runType) &&
      (run.model === 'unknown' || run.model === s.run.model) &&
      (run.framework === 'unknown' || run.framework === s.run.framework));
    const describe = (rows: Sample[], basis: string) => {
      const n = rows.length;
      const count = basis + ', ' + n + (n === 1 ? ' case so far' : ' cases');
      const ratios = rows.flatMap(s => s.ratio === undefined ? [] : [s.ratio]);
      const shared = rows.filter(s => s.ratio !== undefined && s.overlap).length;
      // Minutes counted once say nothing about a single piece when several were open, so the line names how many were.
      const comparison = ', ' + ratios.length + ' estimates made within five observed minutes' +
        (shared ? ', ' + shared + ' may overlap other work' : '') +
        (ratios.length < 10 ? ', too few to say' : ', median allocated activity / estimate ' + median(ratios).toFixed(2));
      if (n < 10) return count + ', too few to say' + comparison;
      const offset = median(rows.map(s => s.delay));
      // A median alone hides the long cases. Calendar time is never divided by minutes of work here.
      const times = rows.map(s => s.minutes).sort((a, b) => a - b);
      const from = (share: number) => times[Math.floor(n * share)].toFixed(1);
      const day = offset === 0 ? 'on the original due date' :
        Math.abs(offset).toFixed(1) + ' min ' + (offset < 0 ? 'before' : 'after') + ' the original due date';
      return count + ', median ' + median(times).toFixed(1) + ' min given to delivered, one in four ' + from(0.75) +
        ' min or more, one in ten ' + from(0.9) + ' min or more, median ' + day + comparison;
    };
    let line = 'Calendar history of orders (30 days, waits included, all sorts of work). ' + describe(comparable, 'This conversation' + (labels.length ? ' (' + labels.join(', ') + ')' : ''));
    if (comparable.length < 10) {
      const wider = index.get('framework:' + run.framework) ?? [];
      if (own.length > comparable.length && (own.length >= 10 || wider.length <= own.length)) line += '. ' + describe(own, 'All orders here');
      else if (wider.length > comparable.length) line += '. ' + describe(wider, 'All orders on ' + run.framework);
    }
    if (lines.size < 2048) lines.set(id, line);
    return line;
  };
}
