import Database from 'better-sqlite3';
import path from 'node:path';
import type { Commitment } from '../monitoring/CommitmentTracker.js';
import { replayOrder, workerProgress, neverGivenAsOrder, type DeliveryTiming } from './orderModel.js';

const minute = 60_000;
const gap = 5 * minute;
type Span = [number, number];

function overlaps(c: Commitment, topic: string, spans: Span[]) {
  if (c.order) {
    if (c.order.adoptedBy || neverGivenAsOrder(c.order)) return false;
    const view = replayOrder(c.order);
    const key = 'telegram:' + topic;
    if (view.assigneeKey !== key && c.order.assignee.conversationKey !== key &&
        !c.order.history.some(e => e.kind === 'reassign' && e.to === key)) return false;
    const from = Date.parse(c.order.createdAt);
    const to = view.closedAt ? Date.parse(view.closedAt) : Infinity;
    return spans.some(([a, b]) => a < to && b > from);
  }
  if (c.type !== 'one-time-action' || String(c.topicId) !== topic) return false;
  const from = Date.parse(c.createdAt);
  const to = c.resolvedAt ? Date.parse(c.resolvedAt) : Infinity;
  return spans.some(([a, b]) => a < to && b > from);
}

// Order and promise deliveries share one timeline. Include measured and older rows
// as boundaries. A stable tie break gives simultaneous deliveries at most one interval.
export function recentDeliveries(rows: Commitment[], now: number, machine: string) {
  const deliveries = rows.flatMap(row => {
    if (row.status !== 'delivered' || row.order?.adoptedBy) return [];
    const view = row.order && replayOrder(row.order);
    const end = view?.closingEvent;
    if (row.order ? end?.kind !== 'deliver' || end.originMachineId !== machine || neverGivenAsOrder(row.order)
      : row.type !== 'one-time-action' || (row.ownerMachineId ?? row.originMachineId ?? machine) !== machine) return [];
    const at = end?.at ?? row.resolvedAt;
    if (!at || !Number.isFinite(Date.parse(at))) return [];
    const key = view?.assigneeKey ?? 'telegram:' + row.topicId;
    return [{ row, end, at, time: Date.parse(at), key }];
  }).sort((a, b) => a.time - b.time || a.row.id.localeCompare(b.row.id));
  const latest = new Map<string, number>();
  const pending = [];
  for (const item of deliveries) {
    const previous = latest.get(item.key);
    latest.set(item.key, item.time);
    const age = now - item.time;
    if (age < 2 * minute || age > 1440 * minute || (item.end ? item.end.timing : item.row.timing)) continue;
    pending.push({ ...item, previous });
    if (pending.length === 24) break;
  }
  return pending;
}

/** Never infer activity from a deadline, a declaration or a peer rollup. */
export function measureDelivery(dir: string, machine: string, rows: Commitment[], row: Commitment, at: string, previousDelivery?: number): DeliveryTiming {
  const block = row.order;
  const from = Date.parse(block?.createdAt ?? row.createdAt);
  const to = Date.parse(at);
  const duration = (start: number): number | 'unknown' => Number.isFinite(to - start) && to >= start ? (to - start) / minute : 'unknown';
  const result: DeliveryTiming = { calendarMinutes: duration(from), elapsedMinutes: 'unknown', observedMinutes: 'unknown',
    countedOnceMinutes: 'unknown', countedCoverage: 'unavailable', estimateTiming: 'unknown',
    coverage: 'unavailable', events: 0, sharedWith: 0, method: 'session union up to five minutes',
    calendarMethod: 'creation to delivery', elapsedMethod: 'worker start to delivery' };
  const missing = (coverage: DeliveryTiming['coverage']): DeliveryTiming => ({ ...result, coverage, countedCoverage: coverage });
  try {
    const view = block && replayOrder(block);
    const progress = block && workerProgress(block);
    const start = progress?.start;
    const cutoff = Math.max(from, previousDelivery ?? from, progress?.handedIn ? Date.parse(progress.handedIn.at) : from);
    const estimate = Date.parse((block ? progress?.estimates[0]?.at : row.estimateAt) ?? '');
    if (start) result.elapsedMinutes = duration(Date.parse(start.at));
    if (result.calendarMinutes === 'unknown') return missing('partial');
    if (!block && (row.ownerMachineId ?? row.originMachineId ?? machine) !== machine) return missing('remote');
    const topic = view ? /^telegram:(-?\d+)$/.exec(view.assigneeKey)?.[1] : row.topicId?.toString();
    if (block && !block.history.some(e => e.kind === 'create')) return missing('partial');
    if (!topic || block?.history.some(e => e.kind === 'reassign' && e.to !== block.assignee.conversationKey)) {
      return missing('unknown assignment');
    }
    const db = new Database(path.join(dir, 'server-data', 'usage-ledger.db'), { readonly: true, timeout: 0 });
    try {
      return db.transaction(() => {
        const local = (db.prepare("SELECT value FROM meta WHERE key = 'machine_id'").get() as { value: string }).value;
        if (local !== machine || block?.history.some(e => e.worker && e.originMachineId !== local)) return missing('remote');
        // Read the two windows independently when the upper bound loses coverage.
        // Clip a stretch crossing the boundary, including one crossing the estimate.
        const sample = (from: number): { coverage: DeliveryTiming['coverage']; events: number; union: Span[] } => {
          let events = 0;
          const missing = (coverage: DeliveryTiming['coverage']) => ({ coverage, events, union: [] as Span[] });
          // A binding often stays open long after the last call. Start from the time index,
          // never an arbitrary prefix of the topic's old sessions. Refuse truncated samples.
          if (db.prepare('SELECT 1 FROM usage_events WHERE ts BETWEEN ? AND ? LIMIT 1 OFFSET 50000').get(from, to)) {
            return missing('partial');
          }
          const hour = 60 * minute;
          if (db.prepare('SELECT 1 FROM pool_rollup_hour WHERE bucket BETWEEN ? AND ? AND topic = ? AND calls > 0 LIMIT 1')
            .get(Math.floor(from / hour) * hour, to, topic) ||
            db.prepare('SELECT 1 FROM pool_bindings WHERE topic_id = ? AND valid_from BETWEEN ? AND ? LIMIT 1')
              .get(topic, from, to)) return missing('remote');
          const requests = db.prepare(`SELECT e.ts, e.session_id, b.valid_from
            FROM usage_events e LEFT JOIN session_bindings b ON b.session_id = e.session_id
              AND b.machine_id = e.machine_id AND b.valid_from <= e.ts AND (b.valid_to IS NULL OR b.valid_to > e.ts)
            WHERE e.ts BETWEEN ? AND ? AND e.machine_id = ? AND e.grain = 'request' AND e.status = 'counted'
              AND COALESCE(e.topic_id, b.topic_id) = ? ORDER BY e.ts LIMIT 10001`)
            .all(from, to, local, topic) as { ts: number; session_id: string | null; valid_from: number | null }[];
          events = requests.length;
          if (requests.length > 10000) return missing('partial');
          const spans: Span[] = [];
          const previous = new Map<string, number>();
          const paired = new Set<string>();
          for (const r of requests) {
            if (!r.session_id) return missing('partial');
            const key = JSON.stringify([r.session_id, r.valid_from]);
            const a = previous.get(key);
            if (a !== undefined && r.ts > a && r.ts - a <= gap) {
              spans.push([a, r.ts]);
              paired.add(key);
            }
            previous.set(key, r.ts);
          }
          if (!requests.length) return missing('no rows');
          if (!spans.length) return missing('too few events');
          // A late first request or a quiet end is a gap. Only a ledger that begins after this piece has lost rows.
          if (paired.size !== previous.size ||
              !db.prepare("SELECT 1 FROM usage_events WHERE ts <= ? AND status = 'counted' ORDER BY ts DESC LIMIT 1").get(from)) {
            return missing('partial');
          }
          const union: Span[] = [];
          for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
            const prev = union[union.length - 1];
            if (prev && a <= prev[1]) prev[1] = Math.max(prev[1], b);
            else union.push([a, b]);
          }
          return { union, coverage: 'observed', events };
        };
        const full = sample(from);
        const counted = full.coverage === 'observed' || cutoff === from ? full : sample(cutoff);
        const minutes = (spans: Span[], left: number, right: number) => spans.reduce((sum, [a, b]) =>
          sum + Math.max(0, Math.min(right, b) - Math.max(left, a)), 0) / minute;
        result.events = full.events;
        result.coverage = full.coverage;
        if (full.coverage === 'observed') {
          result.observedMinutes = minutes(full.union, from, to);
          result.sharedWith = rows.filter(c => c.id !== row.id && Date.parse(c.order?.createdAt ?? c.createdAt) < to &&
            (!c.resolvedAt || Date.parse(c.resolvedAt) > from) && overlaps(c, topic, full.union)).length;
        }
        result.countedCoverage = counted.coverage;
        if (counted.coverage === 'observed') {
          const value = minutes(counted.union, cutoff, to);
          if (value > 0) {
            result.countedOnceMinutes = value;
            if (Number.isFinite(estimate)) result.estimateTiming = minutes(counted.union, cutoff, estimate) <= 5 ? 'early' : 'late';
          } else result.countedCoverage = 'too few events';
        }
        return result;
      })();
    } finally { db.close(); }
  } catch {
    // @silent-fallback-ok: the saved coverage explicitly records a failed read. Delivery must still succeed.
    return missing('unavailable');
  }
}
