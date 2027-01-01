import { neverGivenAsOrder, orderRun, validEstimate, workerProgress, type OrderBlock, type OrderRun, type OrderView } from './orderModel.js';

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

function bucket(run: OrderRun) {
  return { ...run, delivered: 0, noStart: 0, startUnreadable: 0, closerUnknown: 0, measured: 0, unknownDuration: 0, noEstimate: 0,
    elapsed: [] as number[], otherCloser: 0, modelChanged: 0, runChanged: 0, unknownRun: 0, estimateAtStart: [] as Pair[], estimateAfterStart: [] as Pair[] };
}

/** One row per merged order. A delivery stamp can label coverage but cannot supply a missing start. */
export function compareOrders(orders: Array<{ block: OrderBlock; view: OrderView }>) {
  const groups = new Map<string, ReturnType<typeof bucket>>();
  let delivered = 0;
  for (const { block, view } of orders) {
    const end = view.closingEvent;
    if (end?.kind !== 'deliver' || neverGivenAsOrder(block)) continue;
    delivered++;
    const { start, late, startUnreadable } = workerProgress(block);
    const run = orderRun(start ? start.run : end.run);
    const finish = orderRun(end.run);
    const key = JSON.stringify(run);
    const group = groups.get(key) ?? bucket(run);
    groups.set(key, group);
    group.delivered++;
    if (startUnreadable) group.startUnreadable++;
    else if (!start) group.noStart++;
    const elapsed = start ? Date.parse(end.at) - Date.parse(start.at) : NaN;
    const measured = Number.isFinite(elapsed) && elapsed >= 0;
    if (measured) group.measured++;
    else group.unknownDuration++;
    const estimate = start?.estimateMinutes ?? late?.estimateMinutes;
    if (!validEstimate(estimate)) group.noEstimate++;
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
    delivered,
    groups: Array.from(groups.values(), ({ estimateAtStart, estimateAfterStart, elapsed, ...counts }) =>
      ({ ...counts, elapsed: elapsed.length < 10 ? { count: elapsed.length, status: 'too few' }
        : { count: elapsed.length, status: 'measured', medianElapsedMinutes: median(elapsed) },
        estimateAtStart: summary(estimateAtStart), estimateAfterStart: summary(estimateAfterStart) })),
  };
}
