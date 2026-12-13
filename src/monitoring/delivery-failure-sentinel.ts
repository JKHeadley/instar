/**
 * DeliveryFailureSentinel — Layer 3 of telegram-delivery-robustness.
 *
 * Spec: docs/specs/telegram-delivery-robustness.md § 4 Layer 3.
 *
 * Reads the SQLite queue created by Layer 2 (`pending-relay-store`),
 * runs the recovery state machine, and is feature-flag-gated default-OFF.
 *
 * State machine (per row):
 *
 *   queued ──claim──► claimed ──/whoami──► (mismatch → retry)
 *                                  │
 *                                  └──tone-gate──► (422 → delivered-tone-gated)
 *                                          │
 *                                          └──/telegram/reply──► (200 → delivered-recovered
 *                                                                  408 → delivered-ambiguous
 *                                                                  5xx/conn-refused → retry)
 *                                          │
 *                                          └──ttl/attempts exhausted ──► escalated
 *
 * The sentinel never overrides the tone-gate authority (§5 signal-vs-
 * authority compliance). On 422 it finalizes the entry as
 * `delivered-tone-gated` and emits the fixed-template meta-notice on the
 * original topic.
 *
 * Lifecycle: `start()` registers the watchdog tick + (when wsManager is
 * provided) an SSE handler for `delivery_failed` events. `stop()` clears
 * timers and detaches from the event stream. `tick()` is exposed for
 * tests so the recovery loop can be driven without waiting for the
 * 5-minute backstop interval.
 *
 * **Default-OFF.** The constructor enforces nothing; the AgentServer
 * gates instantiation on `config.monitoring.deliveryFailureSentinel.enabled`.
 * Layer 1 + Layer 2 ship unconditionally; Layer 3 is opt-in until the
 * canary criteria in spec § 3i are met.
 */

import { EventEmitter } from 'node:events';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { promises as fsp } from 'node:fs';
import path from 'node:path';
import type { PendingRelayStore, PendingRelayRow } from '../messaging/pending-relay-store.js';
import { evaluatePolicy, reasonToCategory, MAX_ATTEMPTS, TTL_MS } from './delivery-failure-sentinel/recovery-policy.js';
import type { PolicyDecision } from './delivery-failure-sentinel/recovery-policy.js';
import { WhoamiCache } from '../messaging/whoami-cache.js';
import type { MessagingToneGate } from '../core/MessagingToneGate.js';
import { checkToneLocally } from '../messaging/local-tone-check.js';
import {
  TEMPLATES,
  renderEscalation,
  renderStampedeDigest,
  renderRecoveredMarker,
  verifyTemplateIntegrity,
} from '../messaging/system-templates.js';
import { redact } from '../messaging/secret-patterns.js';
import { DegradationReporter } from './DegradationReporter.js';

// ── Configuration ────────────────────────────────────────────────────

export interface SentinelConfig {
  /** Backstop watchdog tick interval. Default 5 minutes (spec §3a). */
  watchdogIntervalMs?: number;
  /**
   * Tick interval when the origin outbox owns recovery. Default 30s, the first
   * retry step a refused send is given; at the 5-minute backstop a reply due in
   * 30s waited minutes. Every attempt still passes the outbox's claim fence.
   */
  originRecoveryIntervalMs?: number;
  /** Per-entry lease duration. Default 90s (spec §3b). */
  leaseDurationMs?: number;
  /** Per-topic delivery rate cap. Default 30s (spec §3c). */
  perTopicRateMs?: number;
  /** Max parallel cross-topic recoveries. Default 4 (spec §3c). */
  maxConcurrent?: number;
  /** Stampede threshold — entries on same topic before digest fires. Default 5 (spec §3c). */
  stampedeThreshold?: number;
  /**
   * Circuit breaker — N consecutive escalation failures within window
   * trips the breaker. Defaults: N=5, window=1h (spec §3f).
   */
  circuitBreakerCount?: number;
  circuitBreakerWindowMs?: number;
  /**
   * L0 zombie-free delivery invariant (drive12 UX-first enforcement spec,
   * Increment 1): a queued entry older than `maxAgeMs` at DEQUEUE time can
   * never auto-deliver — it retires to dead-letter with a dropped-stale
   * record and an aggregated operator digest. Distinct from
   * `restorePurgeAgeMs`, which runs ONCE at startup: this is the invariant
   * on every drain pass, closing the 2026-07-24 zombie-replay class (rows
   * that dodge the startup purge and later become claimable).
   *
   * SHIPS DARK: `enabled` defaults false (today's behavior byte-identical).
   * `maxAgeMs: 0` ⇒ no expiry even when enabled (the data-edit rollback
   * sentinel). Policy source: src/data/outbound-queue-expiry.json
   * ("delivery-recovery" class) + the per-install `outboundQueueExpiry`
   * config flag, wired at the server construction site.
   */
  l0AgeGuard?: { enabled?: boolean; maxAgeMs?: number };
  /**
   * Restore-purge threshold — entries older than this at startup are
   * dropped, not recovered (spec §3h). Default 60 minutes.
   *
   * Was 5 minutes — tuned for a world where restarts are rare. On a
   * frequent-release day (restarts every ~15 min), the one-shot purge ran
   * at EVERY boot and deleted legitimately queued-undelivered messages
   * that simply hadn't gotten a drain window yet (live 2026-06-05: five
   * "restore-purged 1 stale rows" deletions on echo in one day, each a
   * real outbound message — including a milestone report — silently
   * gone). 60 minutes still prevents redelivering genuinely ancient
   * messages after a long outage while surviving restart churn.
   */
  restorePurgeAgeMs?: number;
}

export interface SentinelDeps {
  /** Origin children retain their exact plans and never enter legacy stampede condensation. */
  recoverOrigin?: () => Promise<{ processed: number; recovered: number }>;
  store: PendingRelayStore;
  /** Path to .instar/config.json — used for whoami-cache mtime invalidation. */
  configPath: string;
  /** Live config accessor — re-read on every tick (spec §3d step 1). */
  readConfig: () => { port: number; authToken: string; agentId: string };
  /** This server's bootId (spec §3b). Required — sentinel exits if absent. */
  bootId: string;
  /** Tone gate authority for §3d step 3. Null = no gate configured. */
  toneGate: MessagingToneGate | null;
  /**
   * Subscribe to in-process `delivery_failed` events. Returns an
   * unsubscribe handle. The wsManager fan-out emits these events; the
   * sentinel reacts in <1s rather than waiting for the 5-min watchdog.
   */
  subscribeFailureEvents?: (
    listener: (event: { delivery_id: string; topic_id: number; agentId: string }) => void,
  ) => () => void;
  /** Override clock (tests). */
  now?: () => number;
  /** Override fetch (tests). Default uses node:http to localhost. */
  postReply?: (
    port: number,
    token: string,
    agentId: string,
    topicId: number,
    text: string,
    deliveryId: string,
    isSystem?: boolean,
    /** Serialized queue-row metadata (kind/senderClass/advisoryAck) — the
     *  redrive forwards it whole so a queued automated send is never
     *  mis-kinded (spec outbound-jargon-filepath-gap §2.5). Null on legacy
     *  rows. */
    metadataJson?: string | null,
  ) => Promise<{ status: number; body: string }>;
  /** Whoami cache — defaults to a fresh instance with default deps. */
  whoamiCache?: WhoamiCache;
}

const DEFAULTS: Required<SentinelConfig> = {
  watchdogIntervalMs: 5 * 60 * 1000,
  originRecoveryIntervalMs: 30 * 1000,
  leaseDurationMs: 90 * 1000,
  perTopicRateMs: 30 * 1000,
  maxConcurrent: 4,
  stampedeThreshold: 5,
  circuitBreakerCount: 5,
  circuitBreakerWindowMs: 60 * 60 * 1000,
  restorePurgeAgeMs: 60 * 60 * 1000,
  l0AgeGuard: { enabled: false, maxAgeMs: 24 * 60 * 60 * 1000 },
};

// ── Sentinel ─────────────────────────────────────────────────────────

export interface SentinelEvents {
  'sentinel:started': [];
  'sentinel:stopped': [];
  'sentinel:tick-complete': [{ processed: number; recovered: number; escalated: number }];
  'sentinel:recovered': [{ delivery_id: string; topic_id: number }];
  'sentinel:tone-gated': [{ delivery_id: string; topic_id: number; rule?: string }];
  'sentinel:escalated': [{ delivery_id: string; topic_id: number; category: string }];
  'sentinel:circuit-breaker-tripped': [{ consecutiveFailures: number }];
  'sentinel:circuit-breaker-resumed': [];
  /** L0 age-guard: rows retired at dequeue time for exceeding the class max age. */
  'sentinel:stale-retired': [{ count: number; topicIds: number[]; maxAgeMs: number }];
}

export class DeliveryFailureSentinel extends EventEmitter {
  private readonly cfg: Required<SentinelConfig>;
  private readonly deps: Required<Omit<SentinelDeps, 'subscribeFailureEvents' | 'recoverOrigin'>> & {
    subscribeFailureEvents?: SentinelDeps['subscribeFailureEvents'];
    recoverOrigin?: SentinelDeps['recoverOrigin'];
  };
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private unsubscribe: (() => void) | null = null;
  private running = false;
  private suspended = false;
  private escalationFailures: number[] = []; // ms timestamps
  private inFlight = 0;
  private lastTopicDelivery = new Map<number, number>(); // topic → last delivered ms
  /** L0 age-guard digest coalescing: at most one Attention digest per window. */
  private static readonly L0_DIGEST_COALESCE_MS = 6 * 60 * 60 * 1000;
  private lastStaleDigestAt = 0;
  private staleDigestPending = 0;
  private staleDigestTopics = new Set<number>();
  /** Templates verified at start(). False disables escalation path. */
  private templatesValid = true;
  /** Restored on first start(); used to keep restore-purge a one-shot. */
  private restorePurged = false;
  /**
   * CMT-3286: delivery id + text hash this sentinel's own tone check already
   * passed cleanly (value = when). A retry of the identical text skips only
   * this local check; /telegram/reply still runs its full review on every
   * send, so the text a person receives is always reviewed. Bounded, in memory.
   */
  private readonly localTonePassed = new Map<string, number>();
  private static readonly LOCAL_TONE_PASS_MAX = 256;

  constructor(deps: SentinelDeps, config: SentinelConfig = {}) {
    super();
    this.cfg = {
      watchdogIntervalMs: config.watchdogIntervalMs ?? DEFAULTS.watchdogIntervalMs,
      originRecoveryIntervalMs: config.originRecoveryIntervalMs ?? DEFAULTS.originRecoveryIntervalMs,
      leaseDurationMs: config.leaseDurationMs ?? DEFAULTS.leaseDurationMs,
      perTopicRateMs: config.perTopicRateMs ?? DEFAULTS.perTopicRateMs,
      maxConcurrent: config.maxConcurrent ?? DEFAULTS.maxConcurrent,
      stampedeThreshold: config.stampedeThreshold ?? DEFAULTS.stampedeThreshold,
      circuitBreakerCount: config.circuitBreakerCount ?? DEFAULTS.circuitBreakerCount,
      circuitBreakerWindowMs: config.circuitBreakerWindowMs ?? DEFAULTS.circuitBreakerWindowMs,
      restorePurgeAgeMs: config.restorePurgeAgeMs ?? DEFAULTS.restorePurgeAgeMs,
      l0AgeGuard: config.l0AgeGuard ?? DEFAULTS.l0AgeGuard,
    };
    this.deps = {
      store: deps.store,
      configPath: deps.configPath,
      readConfig: deps.readConfig,
      bootId: deps.bootId,
      toneGate: deps.toneGate,
      subscribeFailureEvents: deps.subscribeFailureEvents,
      recoverOrigin: deps.recoverOrigin,
      now: deps.now ?? (() => Date.now()),
      postReply: deps.postReply ?? defaultPostReply,
      whoamiCache: deps.whoamiCache ?? new WhoamiCache(),
    };
  }

  /**
   * Start the sentinel. Verifies template integrity, performs a one-shot
   * restore-purge of stale rows, registers the SSE listener (if available),
   * and arms the watchdog tick. Idempotent — calling start() while running
   * is a no-op.
   */
  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    // Template integrity check (spec §3f). If templates have been
    // tampered with, disable the escalation path but keep the recovery
    // mainline running — pure 200 deliveries are safe even without
    // templates.
    const integrity = verifyTemplateIntegrity();
    if (!integrity.ok) {
      this.templatesValid = false;
      try {
        DegradationReporter.getInstance().report({
          feature: 'template-integrity-failed',
          primary: 'compiled-in system templates with build-time SHA-256',
          fallback: 'sentinel disables escalation path; recovery mainline still works',
          reason: `templates failed boot integrity check: ${integrity.mismatched.join(', ')}`,
          impact: 'Escalation messages and tone-gate-rejection notices are not sent until templates are restored.',
        });
      } catch {
        // best-effort
      }
    }

    if (!this.restorePurged) {
      try {
        if (!this.deps.recoverOrigin) this.purgeStaleRows();
      } catch (err) {
        console.warn('[delivery-sentinel] restore-purge raised:', err);
      }
      this.restorePurged = true;
    }

    if (this.deps.subscribeFailureEvents) {
      this.unsubscribe = this.deps.subscribeFailureEvents((event) => {
        // Best-effort: kick a tick when a delivery_failed event arrives.
        // We don't await; the tick runs async and emits its own events.
        this.tick().catch((err) => {
          console.warn('[delivery-sentinel] event-driven tick failed:', err);
        });
      });
    }

    this.watchdog = setInterval(() => {
      this.tick().catch((err) => {
        console.warn('[delivery-sentinel] watchdog tick failed:', err);
      });
    }, this.deps.recoverOrigin ? this.cfg.originRecoveryIntervalMs : this.cfg.watchdogIntervalMs);
    // Don't keep the process alive just for this timer.
    if (typeof this.watchdog.unref === 'function') {
      this.watchdog.unref();
    }

    // Immediate first drain — start() leaves no stale backlog. setInterval
    // fires FIRST at +interval (5 min); under a restart cascade (frequent
    // fleet releases) every boot resets the sentinel, and when up-windows are
    // shorter than boot-time + 5 min the queue NEVER drains: live 2026-06-05
    // ~15:40-16:50Z, five queued user messages survived four short up-windows
    // undelivered while FRESH sends in those same windows succeeded. Awaited
    // (not fire-and-forget): tick() already bounds its own per-delivery I/O,
    // and a deterministic "started ⇒ backlog drained once" contract is what
    // makes the cascade behavior testable.
    try {
      await this.tick();
    } catch (err) {
      console.warn('[delivery-sentinel] startup tick failed:', err);
    }

    this.emit('sentinel:started');
  }

  /** Stop the sentinel, clearing the watchdog and detaching listeners. */
  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    if (this.watchdog) {
      clearInterval(this.watchdog);
      this.watchdog = null;
    }
    if (this.unsubscribe) {
      try {
        this.unsubscribe();
      } catch {
        // best-effort
      }
      this.unsubscribe = null;
    }
    this.emit('sentinel:stopped');
  }

  /** True iff the sentinel's circuit breaker is currently tripped. */
  isSuspended(): boolean {
    return this.suspended;
  }

  /**
   * Run one recovery tick. Public so tests can drive recovery without
   * waiting for the watchdog interval.
   *
   * Returns aggregate counters useful for assertions.
   */
  async tick(): Promise<{ processed: number; recovered: number; escalated: number }> {
    if (!this.running) {
      return { processed: 0, recovered: 0, escalated: 0 };
    }
    if (this.suspended) {
      this.maybeResume();
      if (this.suspended) {
        return { processed: 0, recovered: 0, escalated: 0 };
      }
    }

    const counters = { processed: 0, recovered: 0, escalated: 0 };
    if (this.deps.recoverOrigin) {
      try {
        const origin = await this.deps.recoverOrigin();
        counters.processed += origin.processed;
        counters.recovered += origin.recovered;
      } catch (error) { console.warn('[delivery-sentinel] origin recovery held:', error instanceof Error ? error.message : 'unavailable'); }
      // The origin lane imports old rows in place. A failed or bounded import
      // is never permission to execute remaining rows through the old writer.
      this.emit('sentinel:tick-complete', counters);
      return counters;
    }

    // Pull rows that are ready (queued, or claimed-but-stale).
    let candidates = this.selectClaimable();

    // L0 zombie-free delivery invariant (dequeue-time age guard). Runs on
    // EVERY pull, before any row can reach processRow — no path to delivery
    // exists for a row older than the class policy. Dark by default.
    candidates = await this.applyL0AgeGuard(candidates);

    if (candidates.length === 0) {
      this.emit('sentinel:tick-complete', counters);
      return counters;
    }

    // Stampede summarization (spec §3c). When a single topic has more
    // than N entries, pick the most recent and drop the rest with a
    // single digest message.
    const grouped = groupByTopic(candidates);
    const toProcess: PendingRelayRow[] = [];
    for (const [topicId, rows] of grouped.entries()) {
      if (rows.length > this.cfg.stampedeThreshold) {
        await this.handleStampede(topicId, rows);
        toProcess.push(rows[rows.length - 1]); // the stampede policy explicitly drops older rows
        continue;
      }
      // Per-topic rate cap: ≤1 delivery per topic per perTopicRateMs.
      // Send only the oldest queued row for this topic on this tick.
      const last = this.lastTopicDelivery.get(topicId) ?? 0;
      if (this.deps.now() - last < this.cfg.perTopicRateMs) {
        continue; // skip this topic this tick
      }
      // Keep ordinary queued replies in their original order. The stampede
      // branch above is the only policy that intentionally keeps the latest.
      toProcess.push(rows[0]);
      // Also queue the older ones for next tick — they'll be re-selected
      // because we don't transition them on this pass.
    }

    for (const row of toProcess) {
      if (this.inFlight >= this.cfg.maxConcurrent) break;
      counters.processed += 1;
      this.inFlight += 1;
      try {
        const outcome = await this.processRow(row);
        if (outcome === 'recovered') counters.recovered += 1;
        if (outcome === 'escalated') counters.escalated += 1;
      } finally {
        this.inFlight -= 1;
      }
    }

    this.emit('sentinel:tick-complete', counters);
    return counters;
  }

  // ── Internals ──────────────────────────────────────────────────────

  /**
   * L0 zombie-free delivery invariant (drive12 UX-first spec, Increment 1).
   *
   * Partition the claimable rows by age against the class policy; rows past
   * the max age RETIRE to dead-letter (audited 'expired-stale' reason in
   * status_history via transition()) and are summarized in ONE aggregated
   * digest — never delivered, never per-message spam. Age basis is
   * `attempted_at`: the ORIGINAL failed-send time, so no amount of retry
   * churn can refresh a row's age.
   *
   * Fail-safe posture: the guard only ever REMOVES rows from the delivery
   * path; an error inside it (store transition failure, digest failure)
   * must never block the drain of fresh rows, and a disabled/0-age policy
   * makes it a strict pass-through (today's behavior byte-identical).
   */
  private async applyL0AgeGuard(candidates: PendingRelayRow[]): Promise<PendingRelayRow[]> {
    const policy = this.cfg.l0AgeGuard;
    if (!policy?.enabled) return candidates;
    const maxAgeMs = policy.maxAgeMs ?? 0;
    if (maxAgeMs <= 0) return candidates; // 0 ⇒ no expiry (rollback sentinel)

    const now = this.deps.now();
    const fresh: PendingRelayRow[] = [];
    const stale: PendingRelayRow[] = [];
    for (const row of candidates) {
      const bornAt = Date.parse(row.attempted_at);
      if (Number.isFinite(bornAt) && now - bornAt > maxAgeMs) stale.push(row);
      else fresh.push(row); // unparseable age ⇒ treat as fresh (never guess-drop)
    }
    if (stale.length === 0) return fresh;

    const retiredTopics: number[] = [];
    for (const row of stale) {
      try {
        const ageHours = Math.round((now - Date.parse(row.attempted_at)) / 3_600_000);
        const ok = this.deps.store.transition(row.delivery_id, 'dead-letter', {
          claimed_by: null,
          error_body: `expired-stale: L0 age-guard retired at dequeue (age ~${ageHours}h > policy ${Math.round(maxAgeMs / 3_600_000)}h; never delivered)`,
        });
        if (ok) retiredTopics.push(row.topic_id);
      } catch {
        // @silent-fallback-ok: a failed retire leaves the row for the next
        // pass; it still never delivers THIS pass (it is not in `fresh`).
        // Deliberate fail-safe direction — never block the drain on the
        // guard's own bookkeeping.
      }
    }

    if (retiredTopics.length > 0) {
      console.log(
        `[sentinel:l0-age-guard] retired ${retiredTopics.length} stale row(s) at dequeue (policy ${Math.round(maxAgeMs / 3_600_000)}h; topics: ${[...new Set(retiredTopics)].join(', ')})`,
      );
      this.emit('sentinel:stale-retired', { count: retiredTopics.length, topicIds: [...new Set(retiredTopics)], maxAgeMs });
      await this.postStaleDigest(retiredTopics, maxAgeMs);
    }
    return fresh;
  }

  /**
   * ONE aggregated operator digest for retired-stale rows, coalesced to at
   * most one Attention item per `L0_DIGEST_COALESCE_MS` window (calm-alerting
   * — a steady trickle of expiring rows becomes accumulated counts, never a
   * per-pass stream). Best-effort: a digest failure never affects the drain.
   */
  private async postStaleDigest(topicIds: number[], maxAgeMs: number): Promise<void> {
    this.staleDigestPending += topicIds.length;
    for (const t of topicIds) this.staleDigestTopics.add(t);
    const now = this.deps.now();
    if (now - this.lastStaleDigestAt < DeliveryFailureSentinel.L0_DIGEST_COALESCE_MS) return;
    const count = this.staleDigestPending;
    const topics = [...this.staleDigestTopics];
    try {
      const { port, authToken } = this.deps.readConfig();
      const posted = await new Promise<boolean>((resolve) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port,
            path: '/attention',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
            timeout: 5000,
          },
          (res) => {
            const ok = (res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 300;
            res.resume();
            res.on('end', () => resolve(ok));
          },
        );
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
          req.destroy();
          resolve(false);
        });
        req.end(
          JSON.stringify({
            title: `Stale queued replies retired (${count})`,
            body: `The delivery age-guard retired ${count} queued outbound message(s) older than ${Math.round(maxAgeMs / 3_600_000)}h at dequeue time instead of delivering them late (conversations: ${topics.join(', ')}). Nothing was sent; each row is preserved as a dead-letter record with its reason.`,
            priority: 'low',
            source: 'delivery-l0-age-guard',
          }),
        );
      });
      // Counters clear (and the coalesce window stamps) ONLY on a confirmed
      // 2xx — a failed/timed-out/non-2xx post keeps accumulating so the
      // counts are retried on a later pass, never silently lost. The retired
      // rows themselves are already safe regardless (audited dead-letters +
      // the emitted event + log line).
      if (posted) {
        this.lastStaleDigestAt = now;
        this.staleDigestPending = 0;
        this.staleDigestTopics.clear();
      }
    } catch {
      // @silent-fallback-ok: the digest is observability, never a gate —
      // counters are retained and retried on a later pass; the retired rows
      // are already audited dead-letters regardless.
    }
  }

  private selectClaimable(): PendingRelayRow[] {
    const nowIso = new Date(this.deps.now()).toISOString();
    try {
      const rows = this.deps.store.selectClaimable(nowIso, 100);
      // A boot-id change does not itself make an active network send stale.
      // Reclaim only after the timestamped lease expires; the owner renews it
      // while awaiting I/O.
      return rows.filter((row) => {
        if (row.state !== 'claimed') return true;
        return this.isLeaseStale(row);
      });
    } catch (err) {
      console.warn('[delivery-sentinel] selectClaimable raised:', err);
      return [];
    }
  }

  private isLeaseStale(row: PendingRelayRow): boolean {
    if (!row.claimed_by) return true;
    // Format: "<bootId>:<pid>:<leaseUntilIso>"
    const parts = row.claimed_by.split(':');
    if (parts.length < 3) return true;
    const leaseUntilIso = parts.slice(2).join(':');
    const lease = Date.parse(leaseUntilIso);
    if (Number.isNaN(lease)) return true;
    return lease < this.deps.now();
  }

  private async processRow(row: PendingRelayRow): Promise<'recovered' | 'quiet-recorded' | 'escalated' | 'tone-gated' | 'retry' | 'ambiguous'> {
    // Claim the row — write the lease.
    const leaseUntil = new Date(this.deps.now() + this.cfg.leaseDurationMs).toISOString();
    let claimedBy = `${this.deps.bootId}:${process.pid}:${leaseUntil}`;
    // Atomic claim at the drain chokepoint. `transition()` was read-then-write:
    // two sentinel instances that selected the same queued row could both
    // report success and both POST it. CAS binds the claim to the selected
    // state/owner so exactly one drain may send a delivery_id.
    const claimed = this.deps.store.claimCas(row.delivery_id, claimedBy, {
      state: row.state,
      claimed_by: row.claimed_by,
    });
    if (!claimed) {
      // Lost the race — another instance grabbed it (shared worktree case).
      return 'retry';
    }

    let ownershipLost = false;
    const renew = (): boolean => {
      if (ownershipLost) return false;
      const nextLease = new Date(this.deps.now() + this.cfg.leaseDurationMs).toISOString();
      const nextToken = `${this.deps.bootId}:${process.pid}:${nextLease}`;
      if (!this.deps.store.renewClaim(row.delivery_id, claimedBy, nextToken)) {
        ownershipLost = true;
        return false;
      }
      claimedBy = nextToken;
      return true;
    };
    const heartbeat = setInterval(renew, Math.max(1, Math.floor(this.cfg.leaseDurationMs / 3)));
    heartbeat.unref();
    const transitionOwned = (
      state: Parameters<PendingRelayStore['transitionClaimed']>[2],
      fields: Parameters<PendingRelayStore['transitionClaimed']>[3] = {},
    ): boolean => !ownershipLost && this.deps.store.transitionClaimed(row.delivery_id, claimedBy, state, fields);

    try {

    // Re-resolve config — operator may have rotated port/token since enqueue.
    const cfg = this.deps.readConfig();

    // Verify identity via /whoami before any send.
    let whoami: { agentId: string; port: number };
    try {
      whoami = await this.deps.whoamiCache.get(cfg.port, cfg.authToken, this.deps.configPath, cfg.agentId);
    } catch (err) {
      // Network / auth failure → schedule next retry.
      return this.handlePolicyDecision(row, evaluatePolicy({
        httpCode: 0,
        responseBody: err instanceof Error ? err.message.slice(0, 256) : null,
        attempts: row.attempts,
        timeSinceFirstMs: this.deps.now() - Date.parse(row.attempted_at),
        now: this.deps.now,
      }), undefined, transitionOwned);
    }
    if (whoami.agentId !== cfg.agentId) {
      return this.handlePolicyDecision(row, evaluatePolicy({
        httpCode: 403,
        responseBody: JSON.stringify({ error: 'agent_id_mismatch' }),
        attempts: row.attempts,
        timeSinceFirstMs: this.deps.now() - Date.parse(row.attempted_at),
        now: this.deps.now,
      }), undefined, transitionOwned);
    }

    // Re-tone-gate the queued text. Apply redaction first so secrets in
    // the queued body never reach the tone gate provider (defense-in-
    // depth — they shouldn't be there in the first place, but we don't
    // want to amplify a leak by sending it to a third-party LLM).
    const text = redact(row.text.toString('utf-8'));
    // CMT-3286: a retry of text this check already passed cleanly does not pay
    // a second identical model call on the shared login; changed text does.
    const passKey = `${row.delivery_id}\u0000${createHash('sha256').update(text).digest('hex')}`;
    if (!this.hasLocalTonePass(passKey)) {
      const toneResult = await checkToneLocally(this.deps.toneGate, text, {
        channel: 'telegram',
      });
      if (!toneResult.passed) {
        return this.finalizeToneGated(row, transitionOwned, toneResult.rule);
      }
      // Only a clean verdict is remembered; a fail-open is checked again next retry.
      if (toneResult.reason === 'gate-passed') this.rememberLocalTonePass(passKey);
    }

    // POST /telegram/reply with the delivery-id header for server-side dedup.
    let resp: { status: number; body: string };
    try {
      if (!renew()) return 'retry';
      resp = await this.deps.postReply(
        cfg.port,
        cfg.authToken,
        cfg.agentId,
        row.topic_id,
        text,
        row.delivery_id,
        false,
        row.message_metadata ?? null,
      );
    } catch (err) {
      return this.handlePolicyDecision(row, evaluatePolicy({
        httpCode: 0,
        responseBody: err instanceof Error ? err.message.slice(0, 256) : null,
        attempts: row.attempts + 1,
        timeSinceFirstMs: this.deps.now() - Date.parse(row.attempted_at),
        now: this.deps.now,
      }), undefined, transitionOwned);
    }

    const decision = evaluatePolicy({
      httpCode: resp.status,
      responseBody: resp.body.slice(0, 1024),
      attempts: row.attempts + 1,
      timeSinceFirstMs: this.deps.now() - Date.parse(row.attempted_at),
      now: this.deps.now,
    });

    if (resp.status === 200) {
      let receipt: { recorded?: boolean; delivered?: boolean; quietId?: string } = {};
      try { receipt = JSON.parse(resp.body); } catch { /* @silent-fallback-ok: legacy text responses retain existing recovery handling */ }
      if (receipt.recorded === true && receipt.delivered === false && typeof receipt.quietId === 'string' && receipt.quietId.length <= 200) {
        if (!transitionOwned('quiet-recorded', { attempts: row.attempts + 1, http_code: 200, error_body: receipt.quietId })) return 'retry';
        return 'quiet-recorded'; // No delivered counter, recovered marker, or delivery latch.
      }
    }

    if (decision.action === 'finalize-success') {
      // Update last-delivery time for per-topic rate cap.
      this.lastTopicDelivery.set(row.topic_id, this.deps.now());
      if (!transitionOwned('delivered-recovered', {
        attempts: row.attempts + 1,
        http_code: resp.status,
        error_body: null,
      })) return 'retry';
      this.emit('sentinel:recovered', { delivery_id: row.delivery_id, topic_id: row.topic_id });
      // Fire-and-forget recovered-marker follow-up (~2s later, gated on 200).
      const shortId = row.delivery_id.slice(0, 8);
      setTimeout(() => {
        const marker = renderRecoveredMarker(shortId);
        // System-template send — bypass tone gate via header. Failure
        // is logged and dropped (spec §3e), never queued.
        this.deps.postReply(cfg.port, cfg.authToken, cfg.agentId, row.topic_id, marker, row.delivery_id, true)
          .catch((err) => {
            // @silent-fallback-ok: the message itself was delivered; this follow-up marker is logged and dropped by design (spec §3e).
            console.warn(`[delivery-sentinel] recovered-marker send failed for ${shortId}:`, err);
          });
      }, 2000).unref();
      return 'recovered';
    }

    return this.handlePolicyDecision(row, decision, resp.status, transitionOwned);
    } finally {
      clearInterval(heartbeat);
    }
  }

  private hasLocalTonePass(key: string): boolean {
    const at = this.localTonePassed.get(key);
    if (at === undefined) return false;
    // A pass lives no longer than the queue row it was made for.
    if (this.deps.now() - at >= TTL_MS) {
      this.localTonePassed.delete(key);
      return false;
    }
    return true;
  }

  private rememberLocalTonePass(key: string): void {
    this.localTonePassed.delete(key);
    this.localTonePassed.set(key, this.deps.now());
    while (this.localTonePassed.size > DeliveryFailureSentinel.LOCAL_TONE_PASS_MAX) {
      const oldest = this.localTonePassed.keys().next().value;
      if (oldest === undefined) break;
      this.localTonePassed.delete(oldest);
    }
  }

  private async finalizeToneGated(
    row: PendingRelayRow,
    transitionOwned: (state: Parameters<PendingRelayStore['transitionClaimed']>[2], fields?: Parameters<PendingRelayStore['transitionClaimed']>[3]) => boolean,
    rule?: string,
  ): Promise<'tone-gated' | 'retry'> {
    if (!transitionOwned('delivered-tone-gated', {
      attempts: row.attempts + 1,
    })) return 'retry';
    this.emit('sentinel:tone-gated', { delivery_id: row.delivery_id, topic_id: row.topic_id, rule });

    // Send the tone-gate-rejection meta-notice on the original topic.
    if (this.templatesValid) {
      try {
        const cfg = this.deps.readConfig();
        await this.deps.postReply(cfg.port, cfg.authToken, cfg.agentId, row.topic_id, TEMPLATES.toneGateRejection, row.delivery_id, true);
      } catch (err) {
        console.warn('[delivery-sentinel] tone-gate-rejection notice send failed:', err);
      }
    }
    return 'tone-gated';
  }

  private async handlePolicyDecision(
    row: PendingRelayRow,
    decision: PolicyDecision,
    httpCode?: number,
    transitionOwned?: (state: Parameters<PendingRelayStore['transitionClaimed']>[2], fields?: Parameters<PendingRelayStore['transitionClaimed']>[3]) => boolean,
  ): Promise<'recovered' | 'escalated' | 'retry' | 'ambiguous' | 'tone-gated'> {
    switch (decision.action) {
      case 'finalize-success':
        // Handled inline in processRow.
        return 'recovered';

      case 'finalize-tone-gated':
        if (!transitionOwned) return 'retry';
        return this.finalizeToneGated(row, transitionOwned);

      case 'finalize-standing-down':
        // Terminal and SILENT. The row is finalized as delivered-elsewhere: no
        // retry (the muzzle is deliberate) and no escalation (the conversation
        // is alive on the owner machine, so a "couldn't deliver" notice would be
        // a false loss report — the invisible-payload incident's exact shape).
        if (!transitionOwned?.('delivered-ambiguous', {
          attempts: row.attempts + 1,
          http_code: httpCode ?? null,
        })) return 'retry';
        return 'ambiguous';

      case 'finalize-ambiguous':
        if (!transitionOwned?.('delivered-ambiguous', {
          attempts: row.attempts + 1,
          http_code: httpCode ?? null,
        })) return 'retry';
        return 'ambiguous';

      case 'retry':
        if (!transitionOwned?.('queued', {
          attempts: row.attempts + 1,
          next_attempt_at: decision.nextAttemptAt ?? null,
          claimed_by: null,
          http_code: httpCode ?? null,
        })) return 'retry';
        return 'retry';

      case 'escalate':
        if (!transitionOwned) return 'retry';
        return this.escalate(row, decision, transitionOwned);
    }
  }

  private async escalate(
    row: PendingRelayRow,
    decision: PolicyDecision,
    transitionOwned: (state: Parameters<PendingRelayStore['transitionClaimed']>[2], fields?: Parameters<PendingRelayStore['transitionClaimed']>[3]) => boolean,
  ): Promise<'escalated' | 'retry'> {
    const category = reasonToCategory(decision.reason);
    if (!transitionOwned('escalated', {
      attempts: row.attempts + 1,
    })) return 'retry';
    this.emit('sentinel:escalated', { delivery_id: row.delivery_id, topic_id: row.topic_id, category });

    if (!this.templatesValid) {
      this.recordEscalationFailure();
      return 'escalated';
    }

    const duration = humanDuration(this.deps.now() - Date.parse(row.attempted_at));
    const shortId = row.delivery_id.slice(0, 8);
    const body = renderEscalation({ duration, category, shortId });

    const cfg = this.deps.readConfig();
    let topicSent = false;
    for (let attempt = 0; attempt < 2 && !topicSent; attempt++) {
      try {
        const r = await this.deps.postReply(cfg.port, cfg.authToken, cfg.agentId, row.topic_id, body, row.delivery_id, true);
        if (r.status >= 200 && r.status < 300) topicSent = true;
      } catch {
        // try once more
      }
    }

    if (!topicSent) {
      this.recordEscalationFailure();
    } else {
      // Successful escalation — don't count as a failure.
      this.escalationFailures = [];
    }

    return 'escalated';
  }

  private recordEscalationFailure(): void {
    const now = this.deps.now();
    this.escalationFailures.push(now);
    // Keep only failures within the window.
    const cutoff = now - this.cfg.circuitBreakerWindowMs;
    this.escalationFailures = this.escalationFailures.filter((t) => t >= cutoff);
    if (this.escalationFailures.length >= this.cfg.circuitBreakerCount && !this.suspended) {
      this.suspended = true;
      try {
        DegradationReporter.getInstance().report({
          feature: 'delivery-sentinel-suspended',
          primary: 'autonomous recovery via /telegram/reply',
          fallback: 'queue continues to grow; no retries until config rotates or operator resumes',
          reason: `circuit breaker tripped after ${this.escalationFailures.length} consecutive escalation failures within ${Math.round(this.cfg.circuitBreakerWindowMs / 60_000)}m`,
          impact: 'Recovery is paused. Operator may rotate config (auth-relevant fields: port, authToken, agentId) or run `instar sentinel resume` to attempt unsuspend.',
        });
      } catch {
        // best-effort
      }
      this.emit('sentinel:circuit-breaker-tripped', { consecutiveFailures: this.escalationFailures.length });
      this.lastConfigHash = this.computeConfigAuthHash();
    }
  }

  private lastConfigHash: string | null = null;

  private maybeResume(): void {
    // Resume if the auth-relevant config fields have changed since
    // suspension. mtime-based detection is forbidden by spec §3f
    // (forgeable, bumped by unrelated jobs); we hash port + token + agentId.
    const current = this.computeConfigAuthHash();
    if (this.lastConfigHash !== null && current !== this.lastConfigHash) {
      this.suspended = false;
      this.escalationFailures = [];
      this.emit('sentinel:circuit-breaker-resumed');
    }
  }

  private computeConfigAuthHash(): string {
    try {
      const cfg = this.deps.readConfig();
      return createHash('sha256')
        .update(`${cfg.port}\0${cfg.authToken}\0${cfg.agentId}`)
        .digest('hex');
    } catch {
      return '';
    }
  }

  /** Manual resume — used by `instar sentinel resume` CLI handler. */
  resume(): void {
    this.suspended = false;
    this.escalationFailures = [];
    this.emit('sentinel:circuit-breaker-resumed');
  }

  private async handleStampede(topicId: number, rows: PendingRelayRow[]): Promise<void> {
    const last = this.lastTopicDelivery.get(topicId) ?? 0;
    if (this.deps.now() - last < this.cfg.perTopicRateMs) return;

    if (!this.templatesValid) return;

    const cfg = this.deps.readConfig();
    const digest = renderStampedeDigest(rows.length);
    try {
      await this.deps.postReply(cfg.port, cfg.authToken, cfg.agentId, topicId, digest, rows[rows.length - 1].delivery_id, true);
      this.lastTopicDelivery.set(topicId, this.deps.now());
    } catch (err) {
      console.warn('[delivery-sentinel] stampede digest send failed:', err);
    }

    // Drop all but the latest with `delivered-ambiguous` (we don't know
    // if duplicate would have landed; dropping is intentional).
    for (let i = 0; i < rows.length - 1; i++) {
      this.deps.store.transition(rows[i].delivery_id, 'delivered-ambiguous', {});
    }
  }

  private purgeStaleRows(): void {
    // Recovery must never destructively purge accepted outbound work. Older
    // rows remain durable for the bounded stale-incident/attention drain.
    return;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────

function groupByTopic(rows: PendingRelayRow[]): Map<number, PendingRelayRow[]> {
  const out = new Map<number, PendingRelayRow[]>();
  for (const row of rows) {
    const list = out.get(row.topic_id);
    if (list) list.push(row);
    else out.set(row.topic_id, [row]);
  }
  // Sort each topic's list by attempted_at ascending so [0] is oldest,
  // [length-1] is newest (matches spec §3c "most recent").
  for (const list of out.values()) {
    list.sort((a, b) => a.attempted_at.localeCompare(b.attempted_at));
  }
  return out;
}

function humanDuration(ms: number): string {
  if (ms < 60_000) return '<1m';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}

async function defaultPostReply(
  port: number,
  token: string,
  agentId: string,
  topicId: number,
  text: string,
  deliveryId: string,
  isSystem = false,
  metadataJson: string | null = null,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    // Forward the queued row's kind metadata whole (§2.5) — a malformed
    // stored value is dropped rather than failing the redrive.
    let metadata: unknown;
    if (metadataJson) {
      try {
        metadata = JSON.parse(metadataJson);
      } catch {
        /* @silent-fallback-ok — §2.5: a malformed stored metadata value is dropped rather than failing the redrive */
        metadata = undefined;
      }
    }
    const payload = JSON.stringify(metadata ? { text, metadata } : { text });
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Content-Length': String(Buffer.byteLength(payload, 'utf-8')),
      Authorization: `Bearer ${token}`,
      'X-Instar-AgentId': agentId,
      'X-Instar-DeliveryId': deliveryId,
    };
    if (isSystem) headers['X-Instar-System'] = 'true';

    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: `/telegram/reply/${topicId}`,
        method: 'POST',
        headers,
        timeout: 30_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf-8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('telegram-reply request timed out'));
    });
    req.write(payload);
    req.end();
  });
}

// Suppress unused warnings for path/fsp imports kept for future use.
void path;
void fsp;
