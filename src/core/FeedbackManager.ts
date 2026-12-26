import { CANONICAL_FEEDBACK_URL } from './canonicalFeedback.js';
// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Self-Hosting*

/**
 * Feedback Manager — handles the agent-to-origin feedback loop.
 *
 * Stores feedback locally and forwards it to a configured webhook URL.
 * This is the "phone home" mechanism: agents can report issues, request
 * features, and provide feedback that flows back to the Instar maintainers.
 *
 * Part of the "Rising Tide" system — every user's feedback improves
 * the platform for everyone.
 *
 * Security: Sends proper identification headers (User-Agent, X-Instar-Version)
 * so the receiving endpoint can verify requests come from real Instar agents.
 */

import { feedbackSummary } from './feedbackPayload.js';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHmac, createHash } from 'node:crypto';
import type { FeedbackItem, FeedbackConfig } from './types.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { decideFeedbackRetry, parseRetryAfterSeconds } from './feedbackBackoff.js';

/** Maximum number of feedback items stored locally. */
const MAX_FEEDBACK_ITEMS = 1000;
/** An automatic fault report with the same title is filed once in this time. */
const FAULT_REPORT_REPEAT_MS = 24 * 60 * 60 * 1000;

/**
 * How often every machine retries its own un-forwarded feedback in-process. A standby machine
 * runs no scheduled jobs, so the `feedback-retry` job (which only the lead machine runs, and which
 * retries only that machine's own store) never retried a standby's failed forwards: the Laptop held
 * 33 un-forwarded items from 25-28 Nov 2026 until a manual retry. The 429 backoff still applies.
 */
export const FEEDBACK_AUTO_RETRY_INTERVAL_MS = 30 * 60 * 1000;
/** First in-process retry after boot, so a restart does not wait a full interval. */
export const FEEDBACK_AUTO_RETRY_FIRST_DELAY_MS = 2 * 60 * 1000;
/** Random extra delay on the first retry, so a fleet restarting together does not post at once. */
export const FEEDBACK_AUTO_RETRY_FIRST_JITTER_MS = 5 * 60 * 1000;

/** Default salt for pseudonym generation when no shared secret is configured. */
const DEFAULT_PSEUDONYM_SALT = 'instar-default-salt';

export interface FeedbackQualityResult {
  valid: boolean;
  reason?: string;
}

export class FeedbackManager {
  private config: FeedbackConfig;
  private feedbackFile: string;
  private version: string;
  /** Cache of agentName -> pseudonym for resolvePseudonym reverse lookups */
  private pseudonymMap: Map<string, string> = new Map();
  /**
   * Webhook backoff state (L364). When the canonical feedback endpoint rate-limits
   * us (429/503), we stop POSTing until `webhookNextRetryAtMs` and grow the wait
   * with `webhookConsecutive429s`. In-memory by design: a restart re-probes once
   * (one cycle) then re-backs-off — back-compatible and self-correcting. This is
   * what stops `retryUnforwarded()` from re-POSTing the whole backlog every cycle.
   */
  private webhookNextRetryAtMs = 0;
  private webhookConsecutive429s = 0;
  /** One retry pass at a time: the in-process timer, the job and the route share it. */
  private retryInFlight: Promise<{ retried: number; succeeded: number }> | null = null;

  constructor(config: FeedbackConfig, private readonly stateDir = path.dirname(config.feedbackFile)) {
    if (config.webhookUrl) {
      FeedbackManager.validateWebhookUrl(config.webhookUrl);
    }
    this.config = config;
    this.feedbackFile = config.feedbackFile;
    this.version = config.version || '0.0.0';
  }

  /** Consult the owner record again for every attempt, including mid-batch revocation. */
  canForward(item: FeedbackItem): boolean {
    if (!this.config.enabled || this.config.webhookUrl !== CANONICAL_FEEDBACK_URL ||
        typeof item.id !== 'string' || !/^fb-[a-f0-9]{8}-[a-f0-9]{3}$/.test(item.id)) return false;
    try {
      const record = JSON.parse(fs.readFileSync(path.join(this.stateDir, 'state', 'feedback-consent.json'), 'utf8'));
      return record.version === 1 && record.decision === 'yes' &&
        typeof record.decidedAt === 'string' && new Date(record.decidedAt).toISOString() === record.decidedAt &&
        Date.parse(record.decidedAt) <= Date.parse(item.submittedAt) && Date.parse(item.submittedAt) <= Date.now();
    } catch {
      // @silent-fallback-ok — a missing or unreadable decision leaves the report on this machine.
      return false;
    }
  }

  private webhookBody(item: FeedbackItem): string {
    // A caller label is not proof that a person asked to share text.
    return JSON.stringify({
      feedbackId: item.id,
      type: ['bug', 'feature', 'improvement', 'question', 'hallucination', 'other'].includes(item.type) ? item.type : 'other',
      ...feedbackSummary(item.title),
      instarVersion: this.version,
    });
  }

  /** Standard headers that identify this as a legitimate Instar agent. */
  private getWebhookHeaders(body: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': `instar/${this.version} (node/${process.version})`,
      'X-Instar-Version': this.version,
    };

    // HMAC-SHA256 signing if shared secret is configured
    if (this.config.sharedSecret) {
      const timestamp = Date.now().toString();
      const signature = createHmac('sha256', this.config.sharedSecret)
        .update(`${timestamp}.${body}`)
        .digest('hex');
      headers['X-Instar-Signature'] = signature;
      headers['X-Instar-Timestamp'] = timestamp;
    }

    return headers;
  }

  /** Validate webhook URL is HTTPS and not pointing to internal addresses. */
  private static validateWebhookUrl(url: string): void {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`FeedbackManager: invalid webhook URL: ${url}`);
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('FeedbackManager: webhook URL must use HTTPS');
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0' ||
        host.startsWith('10.') || host.startsWith('192.168.') || host.endsWith('.local') ||
        host.startsWith('169.254.') || host === '[::1]') {
      throw new Error('FeedbackManager: webhook URL must not point to internal addresses');
    }
  }

  /**
   * Validate feedback content quality.
   * Checks for whitespace-only input, minimum description length, and duplicate titles.
   */
  validateFeedbackQuality(title: string, description: string): FeedbackQualityResult {
    // Title must not be just whitespace
    if (!title.trim()) {
      return { valid: false, reason: 'Title must contain non-whitespace content' };
    }

    // Description must have at least 20 chars of real content (strip whitespace/punctuation)
    const realContent = description.replace(/[\s\p{P}]/gu, '');
    if (realContent.length < 20) {
      return { valid: false, reason: 'Description must contain at least 20 characters of real content' };
    }

    // Check for duplicate titles against last 50 items
    const recent = this.loadFeedback().slice(-50);
    const normalizedTitle = title.trim().toLowerCase();
    const isDuplicate = recent.some(f => f.title.trim().toLowerCase() === normalizedTitle);
    if (isDuplicate) {
      return { valid: false, reason: 'A feedback item with this title already exists' };
    }

    return { valid: true };
  }

  /**
   * Generate a stable pseudonym for an agent name.
   * Uses SHA-256 of (agentName + secret), truncated to 12 hex chars, prefixed with "agent-".
   */
  generatePseudonym(agentName: string): string {
    const secret = this.config.sharedSecret || DEFAULT_PSEUDONYM_SALT;
    const hash = createHash('sha256').update(agentName + secret).digest('hex');
    const pseudonym = `agent-${hash.slice(0, 12)}`;
    // Cache the mapping for reverse lookups
    this.pseudonymMap.set(pseudonym, agentName);
    return pseudonym;
  }

  /**
   * Resolve a pseudonym back to the real agent name.
   * Only works locally since it requires the cached mapping (which needs the secret).
   */
  resolvePseudonym(pseudonym: string): string | null {
    // Check in-memory cache first
    if (this.pseudonymMap.has(pseudonym)) {
      return this.pseudonymMap.get(pseudonym)!;
    }

    // Rebuild cache from stored feedback
    const items = this.loadFeedback();
    for (const item of items) {
      if (item.agentName) {
        const generated = this.generatePseudonym(item.agentName);
        if (generated === pseudonym) {
          return item.agentName;
        }
      }
    }

    return null;
  }

  /**
   * Submit feedback — stores locally and forwards to webhook.
   */
  async submit(item: Omit<FeedbackItem, 'id' | 'submittedAt' | 'forwarded' | 'agentPseudonym'>): Promise<FeedbackItem> {
    // DegradationReporter remembers what it filed only until the server restarts; this list outlives that.
    if (item.title.startsWith('[DEGRADATION] ')) {
      const onFile = this.loadFeedback().find((f) =>
        f.title === item.title && Date.now() - Date.parse(f.submittedAt) < FAULT_REPORT_REPEAT_MS);
      if (onFile) return onFile;
    }

    const agentPseudonym = this.generatePseudonym(item.agentName);

    const feedback: FeedbackItem = {
      ...item,
      id: `fb-${randomUUID().slice(0, 12)}`,
      agentPseudonym,
      submittedAt: new Date().toISOString(),
      forwarded: false,
    };

    // Forward to webhook if enabled (before persisting, so we know result).
    // Skip the POST entirely while we're in a rate-limit backoff window (L364):
    // hammering a 429-ing endpoint only makes it worse. The local record is still
    // written below, so retryUnforwarded() will pick it up once the window passes.
    if (this.canForward(feedback) && Date.now() >= this.webhookNextRetryAtMs) {
      try {
        const body = this.webhookBody(feedback);
        const response = await fetch(this.config.webhookUrl, {
          method: 'POST',
          redirect: 'error',
          headers: this.getWebhookHeaders(body),
          body,
          signal: AbortSignal.timeout(10000), // 10s timeout
        });

        const decision = decideFeedbackRetry({
          ok: response.ok,
          status: typeof response.status === 'number' ? response.status : null,
          retryAfterSec: parseRetryAfterSeconds(response.headers?.get?.('retry-after')),
          nowMs: Date.now(),
          consecutive429s: this.webhookConsecutive429s,
        });
        this.webhookNextRetryAtMs = decision.nextRetryAtMs;
        this.webhookConsecutive429s = decision.consecutive429s;
        if (decision.markForwarded) {
          feedback.forwarded = true;
          console.log(`[feedback] Forwarded to webhook`);
        } else {
          console.error(`[feedback] Webhook returned ${response.status}: ${response.statusText} — ${decision.reason}`);
        }
      } catch (err) {
        // Don't fail on webhook errors — the local record is the receipt
        console.error(`[feedback] Webhook failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Store locally in a single write (eliminates append+update race condition)
    this.appendFeedback(feedback);

    return feedback;
  }

  /**
   * List all stored feedback.
   */
  list(): FeedbackItem[] {
    return this.loadFeedback();
  }

  /**
   * Get a single feedback item by ID.
   */
  get(id: string): FeedbackItem | null {
    const items = this.loadFeedback();
    return items.find(f => f.id === id) ?? null;
  }

  /**
   * Retry forwarding any un-forwarded feedback.
   */
  async retryUnforwarded(): Promise<{ retried: number; succeeded: number }> {
    if (this.retryInFlight) return this.retryInFlight;
    this.retryInFlight = this.retryUnforwardedOnce().finally(() => { this.retryInFlight = null; });
    return this.retryInFlight;
  }

  /**
   * Retry this machine's un-forwarded feedback every `intervalMs`, in-process and independent of the
   * job scheduler (which does not run jobs on a standby machine). Returns a stop function. The timer
   * is unref'd so it never holds the process open.
   */
  startAutoRetry(opts: { intervalMs?: number; firstDelayMs?: number; jitterMs?: number; onResult?: (r: { retried: number; succeeded: number }) => void } = {}): () => void {
    const intervalMs = opts.intervalMs ?? FEEDBACK_AUTO_RETRY_INTERVAL_MS;
    const run = () => {
      this.retryUnforwarded().then((r) => {
        if (r.retried > 0) console.log(`[feedback] auto-retry: ${r.succeeded}/${r.retried} forwarded`);
        opts.onResult?.(r);
      }).catch((err) => {
        // @silent-fallback-ok — logged; the next interval retries again
        console.error(`[feedback] auto-retry failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    };
    let interval: ReturnType<typeof setInterval> | null = null;
    const first = setTimeout(() => {
      run();
      interval = setInterval(run, intervalMs);
      interval.unref?.();
    }, (opts.firstDelayMs ?? FEEDBACK_AUTO_RETRY_FIRST_DELAY_MS) + Math.floor(Math.random() * (opts.jitterMs ?? FEEDBACK_AUTO_RETRY_FIRST_JITTER_MS)));
    first.unref?.();
    return () => { clearTimeout(first); if (interval) clearInterval(interval); };
  }

  private async retryUnforwardedOnce(): Promise<{ retried: number; succeeded: number }> {
    const items = this.loadFeedback();
    const unforwarded = items.filter(f => !f.forwarded);

    if (!this.config.enabled || !this.config.webhookUrl || unforwarded.length === 0) {
      return { retried: 0, succeeded: 0 };
    }

    // Respect an active rate-limit backoff window (L364): if the endpoint just
    // 429'd us, do NOT re-POST the whole backlog this cycle — that is exactly the
    // self-reinforcing storm this fixes (661 items × every cycle = thousands of 429s).
    if (Date.now() < this.webhookNextRetryAtMs) {
      return { retried: 0, succeeded: 0 };
    }

    let succeeded = 0;
    let attempted = 0;
    for (const item of unforwarded) {
      if (!this.canForward(item)) continue;
      attempted++;
      let decisionBreak = false;
      try {
        const body = this.webhookBody(item);
        const response = await fetch(this.config.webhookUrl, {
          method: 'POST',
          redirect: 'error',
          headers: this.getWebhookHeaders(body),
          body,
          signal: AbortSignal.timeout(10000),
        });

        const decision = decideFeedbackRetry({
          ok: response.ok,
          status: typeof response.status === 'number' ? response.status : null,
          retryAfterSec: parseRetryAfterSeconds(response.headers?.get?.('retry-after')),
          nowMs: Date.now(),
          consecutive429s: this.webhookConsecutive429s,
        });
        this.webhookNextRetryAtMs = decision.nextRetryAtMs;
        this.webhookConsecutive429s = decision.consecutive429s;
        if (decision.markForwarded) {
          item.forwarded = true;
          succeeded++;
        }
        // Rate-limited → stop the batch NOW; the rest retry after the backoff window.
        if (decision.breakBatch) {
          console.error(`[feedback] retry batch halted after ${attempted}/${unforwarded.length}: ${decision.reason}`);
          decisionBreak = true;
        }
      } catch {
        // @silent-fallback-ok — network/timeout: retry on next cycle
      }
      if (decisionBreak) break;
    }

    if (succeeded > 0) {
      // Re-read before writing: the network calls above can take minutes, and a submit() in that
      // window appended a new item that the snapshot loaded at the start does not hold. Writing the
      // snapshot back would delete it.
      // An empty fresh read with a non-empty snapshot means the file vanished or did not parse
      // mid-pass; keep the snapshot (with its forwarded flags) rather than write an empty store.
      const forwardedIds = new Set(unforwarded.filter(f => f.forwarded).map(f => f.id));
      const fresh = this.loadFeedback();
      if (fresh.length === 0 && items.length > 0) {
        this.saveFeedback(items);
      } else {
        for (const f of fresh) if (forwardedIds.has(f.id)) f.forwarded = true;
        this.saveFeedback(fresh);
      }
    }

    return { retried: attempted, succeeded };
  }

  // ── Private helpers ──────────────────────────────────────────────

  private loadFeedback(): FeedbackItem[] {
    if (!fs.existsSync(this.feedbackFile)) return [];
    let raw: string;
    try {
      raw = fs.readFileSync(this.feedbackFile, 'utf-8');
    } catch {
      return [];
    }
    try {
      const items: unknown = JSON.parse(raw);
      if (Array.isArray(items)) return items as FeedbackItem[];
    } catch { /* @silent-fallback-ok — not JSON: handled below like any other damaged content */ }
    // The next save replaces this file, so damaged content moves aside instead of being overwritten.
    const kept = `${this.feedbackFile}.damaged-${Date.now()}`;
    try {
      fs.renameSync(this.feedbackFile, kept);
      console.warn(`[feedback] ${this.feedbackFile} is damaged; kept as ${kept}, starting a new list`);
    } catch { /* @silent-fallback-ok — another process moved it first */ }
    return [];
  }

  private saveFeedback(items: FeedbackItem[]): void {
    const dir = path.dirname(this.feedbackFile);
    fs.mkdirSync(dir, { recursive: true });
    // Atomic write: unique temp filename prevents concurrent corruption
    const tmpPath = `${this.feedbackFile}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2));
      fs.renameSync(tmpPath, this.feedbackFile);
    } catch (err) {
      try { SafeFsExecutor.safeUnlinkSync(tmpPath, { operation: 'src/core/FeedbackManager.ts:293' }); } catch { /* ignore */ }
      throw err;
    }
  }

  private appendFeedback(item: FeedbackItem): void {
    let items = this.loadFeedback();
    items.push(item);
    // Cap feedback items to prevent unbounded file growth
    if (items.length > MAX_FEEDBACK_ITEMS) {
      items = capFeedbackItems(items, MAX_FEEDBACK_ITEMS);
    }
    this.saveFeedback(items);
  }

  private updateFeedback(updated: FeedbackItem): void {
    const items = this.loadFeedback();
    const idx = items.findIndex(f => f.id === updated.id);
    if (idx >= 0) {
      items[idx] = updated;
      this.saveFeedback(items);
    }
  }
}

/**
 * Keep at most `max` items, dropping the oldest FORWARDED ones first. An un-forwarded item is the
 * only copy of that report, so it is dropped only when every remaining item is un-forwarded.
 * Order is preserved.
 */
export function capFeedbackItems(items: FeedbackItem[], max: number): FeedbackItem[] {
  if (items.length <= max) return items;
  let excess = items.length - max;
  const drop = new Set<number>();
  for (let i = 0; i < items.length && excess > 0; i++) {
    if (items[i].forwarded) { drop.add(i); excess--; }
  }
  for (let i = 0; i < items.length && excess > 0; i++) {
    if (!drop.has(i)) { drop.add(i); excess--; }
  }
  return items.filter((_, i) => !drop.has(i));
}
