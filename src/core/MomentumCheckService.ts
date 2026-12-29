/**
 * Project Momentum typed checks (docs/specs/project-momentum-registry-additions.md §5.2).
 *
 * Each tick, over the complete union, for every active node whose check the judge has accepted:
 * - `command` checks run on the machine that wrote the node revision (its own local copy), through
 *   MomentumCommandRunner. They run once the check is accepted, again when the project session asks,
 *   and never more often than the runner's 30-minute floor.
 * - `pr-merged` and `ci-green` are read-only; only the lease holder runs them, reading the same
 *   authenticated GitHub seams the wait checks use. The tested artifact is the PR head or the run.
 * - `metric-reached` is read-only too: the newest reading of the project's own number (ProjectMetricMilestone).
 * - `doc-published` verifies only publication in this project. `owner-confirms` goes through the
 *   existing owner-confirm path and is never run here.
 * Results are written as `check-result` records (writer `origin-runner` for commands, `server` for
 * read-only checks). The judge (S4) turns them into done rulings.
 */
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { foldProjectMomentum, type MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { MomentumCommandRunner } from './MomentumCommandRunner.js';
import type { SourceReading } from './MomentumWaitCheck.js';
import type { MetricCheckReader } from '../server/projectMomentumMetricCheck.js';
import { compareHlc } from './TopicPinReplicatedStore.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';

export interface CheckServiceDeps {
  enabled: () => boolean;
  holdsLease: () => boolean;
  readUnion: () => MomentumUnionRead;
  runner: MomentumCommandRunner;
  /** Deterministic readers (S3) for read-only checks: `pr` by number, `ci-run` by id. */
  readPr: ((ref: string) => Promise<SourceReading>) | null;
  readCiRun: ((ref: string) => Promise<SourceReading>) | null;
  /** The project's own numbers; absent while the metrics service isn't there. */
  readDocument?: (key: string, spec: string) => SourceReading;
  readMetric?: MetricCheckReader | null;
  writeServerResult: (conversationKey: string, body: Record<string, unknown>) => { outcome: string };
  now?: () => number;
  intervalMs?: number;
}

/** The origin (writing machine) of each node's newest revision, from the raw union. */
export function nodeOrigins(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string): Map<string, string> {
  const best = new Map<string, { origin: string; hlc: HlcTimestamp }>();
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown>; hlc?: HlcTimestamp };
    if (d.recordType !== 'milestone-node' || d.conversationKey !== conversationKey || typeof d.body?.nodeId !== 'string' || !d.hlc) continue;
    const prev = best.get(d.body.nodeId);
    if (!prev || compareHlc(d.hlc, prev.hlc) > 0) best.set(d.body.nodeId, { origin: e.origin, hlc: d.hlc });
  }
  return new Map([...best].map(([k, v]) => [k, v.origin]));
}

/**
 * The newest check result for a node revision (ms): `settledAt` counts only passed or failed outcomes;
 * `anyAt` also counts couldn't-check, which retries after the runner's floor.
 */
export function lastResultAt(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, nodeId: string, hash: string): { settledAt: number | null; anyAt: number | null; couldNotStreak: number; lastReason: string | null; lastCouldNotAt: number | null } {
  let settledAt: number | null = null;
  let at: number | null = null;
  const rows: Array<{ p: number; outcome: string; reason: string | null }> = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number } };
    if (d.recordType !== 'check-result' || d.conversationKey !== conversationKey || d.body?.nodeId !== nodeId || d.body?.acceptanceHash !== hash) continue;
    if (d.writerRole !== 'server' && d.writerRole !== 'origin-runner') continue;
    const p = d.hlc?.physical ?? 0;
    at = Math.max(at ?? 0, p);
    const outcome = String(d.body?.outcome ?? '');
    if (outcome === 'passed' || outcome === 'failed') settledAt = Math.max(settledAt ?? 0, p);
    if (outcome !== 'started') rows.push({ p, outcome, reason: typeof d.body?.reason === 'string' ? d.body.reason : null });
  }
  rows.sort((a, b) => a.p - b.p);
  let couldNotStreak = 0;
  for (let i = rows.length - 1; i >= 0 && rows[i].outcome === 'couldnt-check'; i--) couldNotStreak++;
  const lastRow = rows[rows.length - 1];
  return { settledAt, anyAt: at, couldNotStreak, lastReason: lastRow?.outcome === 'couldnt-check' ? lastRow.reason : null, lastCouldNotAt: lastRow?.outcome === 'couldnt-check' ? lastRow.p : null };
}

/** Has the judge ruled done or not-done on this node revision since `since`? */
export function ruledSince(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, nodeId: string, hash: string, since: number): boolean {
  return entries.some((e) => {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number } };
    return d.recordType === 'done-judgment' && d.writerRole === 'judge' && d.conversationKey === conversationKey && d.body?.kind === 'done' && d.body.nodeId === nodeId && d.body.acceptanceHash === hash
      && (d.body.verdict === 'done' || d.body.verdict === 'not-done') && (d.hlc?.physical ?? 0) >= since;
  });
}

/** After N couldn't-check results in a row, wait 30 minutes doubling (never beyond four hours) before trying again. */
export function couldNotBackoffMs(streak: number): number { return streak <= 0 ? 0 : Math.min(4 * 3_600_000, 30 * 60_000 * 2 ** Math.min(streak - 1, 10)); }

export class MomentumCheckService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  /** Session requests for a run (by conversation + node), honoured at the next tick within the runner's floor. */
  private requested = new Set<string>();
  private lastReadOnly = new Map<string, number>();

  constructor(private readonly d: CheckServiceDeps) {}

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.tick(); }, this.d.intervalMs ?? 180_000);
    this.timer.unref?.();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** The project session asks for its node's check to run (the route has already proved the session). */
  request(conversationKey: string, nodeId: string): void {
    // Bounded per conversation, so one session can't crowd out others' requests.
    const mine = [...this.requested].filter((k) => k.startsWith(`${conversationKey}\u0000`));
    if (mine.length >= 50) this.requested.delete(mine[0]);
    this.requested.add(`${conversationKey}\u0000${nodeId}`);
  }

  async tick(): Promise<{ ran: number; skipped: number } | null> {
    if (this.ticking || !this.d.enabled()) return null;
    this.ticking = true;
    try {
      const read = this.d.readUnion();
      if (!read.complete) return null;
      const now = this.now();
      let ran = 0; let skipped = 0;
      const keys = [...new Set(read.entries.filter((e) => e.data.recordType === 'milestone-node').map((e) => String(e.data.conversationKey)))];
      for (const key of keys) {
        const view = foldProjectMomentum(key, read.entries, now);
        const origins = nodeOrigins(read.entries, key);
        for (const n of view.nodes) {
          if (n.status !== 'active' || !n.checkAccepted) continue;
          const rk = `${key}\u0000${n.nodeId}`;
          const last = lastResultAt(read.entries, key, n.nodeId, n.acceptanceHash);
          const asked = this.requested.has(rk);
          const measured = n.check.type === 'metric-reached' ? this.d.readMetric?.newestAt({ conversationKey: key, nodeId: n.nodeId, spec: n.check.spec }) ?? null : null;
          // A measured pass the judge hasn't ruled on is written again for newer readings, so the ruling can stand on them.
          const again = measured !== null && last.settledAt !== null && measured > last.settledAt && !ruledSince(read.entries, key, n.nodeId, n.acceptanceHash, last.settledAt);
          if (last.settledAt !== null && !asked && !again) { skipped++; continue; } // a settled result exists for this revision; rerun only on request
          // Couldn't-check backs off: 30 minutes doubling, so an unrunnable check never loops on the store.
          // A number measured again since then is new evidence: tried once more, at once.
          const newer = measured !== null && last.lastCouldNotAt !== null && measured > last.lastCouldNotAt;
          if (!newer && last.lastCouldNotAt !== null && now - last.lastCouldNotAt < couldNotBackoffMs(last.couldNotStreak) && !asked) { skipped++; continue; }
          // Only a newly stored result starts a wait. A skipped poll or failed write does not.
          const logWait = () => {
            const until = new Date(this.now() + couldNotBackoffMs(last.couldNotStreak + 1));
            // Contact-based channels can carry a phone number or email address.
            const label = /^(telegram|app|slack):/.test(key) ? `${key} ${n.nodeId}` : n.nodeId;
            console.log(`[MomentumCheckService] Project check ${label} could not run. Automatic retry waits until ${until.toISOString()}.`);
          };
          if (n.check.type === 'command') {
            const out = await this.d.runner.run({ conversationKey: key, nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, origin: origins.get(n.nodeId) ?? '', check: n.check }, { lastResultAt: last.anyAt });
            // Another machine runs it, or it isn't due yet: keep the request for when it is.
            if ('skipped' in out && (out.skipped === 'not-origin-machine' || out.skipped === 'not-due')) continue;
            this.requested.delete(rk);
            if ('recorded' in out && out.recorded) logWait();
            if ('ran' in out && out.ran) ran++; else skipped++;
            continue;
          }
          if (!this.d.holdsLease()) continue; // read-only checks: the lease holder only
          if (n.check.type === 'owner-confirms') continue;
          const lastRo = this.lastReadOnly.get(`${rk}\u0000${n.acceptanceHash}`) ?? 0;
          if (now - lastRo < (this.d.intervalMs ?? 180_000)) continue;
          this.lastReadOnly.set(`${rk}\u0000${n.acceptanceHash}`, now);
          this.requested.delete(rk);
          const reader = n.check.type === 'pr-merged' ? this.d.readPr : n.check.type === 'ci-green' ? this.d.readCiRun
            : n.check.type === 'doc-published' && this.d.readDocument ? async (spec: string) => this.d.readDocument!(key, spec)
            : n.check.type === 'metric-reached' && this.d.readMetric ? async (spec: string) => this.d.readMetric!.read({ conversationKey: key, nodeId: n.nodeId, spec }) : null;
          const base = { nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, recordedAt: new Date(now).toISOString() };
          const couldNot = (reason: string) => {
            const result = this.d.writeServerResult(key, { ...base, outcome: 'couldnt-check', reason, countsTowardStreak: true });
            if (result.outcome === 'emitted') logWait();
          };
          if (!reader) {
            // Written once per node revision: retrying can't make a reader appear.
            if (last.lastReason !== `no-reader:${n.check.type}`) this.d.writeServerResult(key, { ...base, outcome: 'couldnt-check', reason: `no-reader:${n.check.type}`, countsTowardStreak: true });
            skipped++;
            continue;
          }
          let r: SourceReading;
          try { r = await reader(n.check.spec); } catch { r = { ok: false, reason: 'reader-error' }; }
          if (!r.ok) { couldNot(r.reason); skipped++; continue; }
          const passed = n.check.type === 'pr-merged' ? r.state === 'merged' : n.check.type === 'metric-reached' ? r.state === 'reached' : n.check.type === 'doc-published' ? r.state === 'published' : r.state === 'completed:success';
          // Only a terminal reading is a result: an open PR, a running CI run or a number still on its way isn't a failure yet.
          const terminal = n.check.type === 'pr-merged' ? r.state === 'merged' || r.state === 'closed' : n.check.type === 'metric-reached' || n.check.type === 'doc-published' ? passed : r.state.startsWith('completed:');
          if (!terminal) { skipped++; continue; }
          this.d.writeServerResult(key, { ...base, passed, outcome: passed ? 'passed' : 'failed', artifactHash: r.fingerprint, state: r.state });
          ran++;
        }
      }
      return { ran, skipped };
    } finally { this.ticking = false; }
  }
}
