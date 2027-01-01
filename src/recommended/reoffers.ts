/**
 * Asking again after a no, when a real problem shows up that a service would fix
 * (docs/specs/recommended-services.md, "Re-offering after a no" reason 1 and "Real-problem events").
 *
 * Deterministic: no model decides anything here. Pure, so every machine and every test reaches the same answer
 * from the same ledger. Recording and sending live in the routes. A re-offer writes to the ledger only and never
 * changes the choice, so a no stands until a confirmed yes.
 *
 * The floor, all in code:
 * - The service must be available, and its choice must be `no`, or unset with a delivered offer (`offered`).
 * - The problem must come after that no or offer, and be fresh (EVENT_FRESH_MS), so turning the switch on
 *   never digs up an old problem.
 * - Each kind re-offers a given service at most once per cool-off: 90, then 180, then 360 days, staying there.
 * - At most one re-offer a day across services. A capped problem waits rather than being dropped.
 * - Spent on delivery: only an `offered` row (the platform's message id) uses up the allowance. A reservation
 *   (`pending`) with no delivery is released after REOFFER_PENDING_TTL_MS.
 */
import type { CatalogRow } from './catalog.js';
import { isServiceAvailable } from './catalog.js';
import type { EffectiveChoice, OfferState, ReofferRow } from './RecommendedServicesLedger.js';

const DAY_MS = 24 * 60 * 60_000;

/** A reservation that never got a message id is released after this long. */
export const REOFFER_PENDING_TTL_MS = 7 * DAY_MS;
/** At most one re-offer in this window, across every service. */
export const REOFFER_DAILY_WINDOW_MS = DAY_MS;
/** A problem older than this never triggers a re-offer. */
export const EVENT_FRESH_MS = 30 * DAY_MS;
/** The same kind of problem is recorded at most once in this window, so a burst of voice notes is one event. */
export const EVENT_DEDUPE_MS = DAY_MS;

/** The wait before the same kind may re-offer the same service again, after `delivered` re-offers so far. */
export function cooloffMs(delivered: number): number {
  if (delivered <= 0) return 0;
  if (delivered === 1) return 90 * DAY_MS;
  if (delivered === 2) return 180 * DAY_MS;
  return 360 * DAY_MS;
}

export interface ProblemKind {
  /** The service this kind re-offers (the first choice, when `alternate` is set). */
  service: string;
  /**
   * The service offered instead once `service` is already a yes, or this kind has already re-offered it
   * (spec: "Tailscale, then Cloudflare if Tailscale is already `yes` or this kind already re-offered it").
   */
  alternate?: string;
  /** Why the agent is asking now, in fixed words. Never includes error text. */
  why: string;
}

/**
 * The real-problem table. Each kind is called only from its named source: `voice-unreadable` from the shared
 * transcription wrapper, `secret-lost` from the boot check over the loaded config, `state-loss-risk` from the restore marker
 * read at start, `address-repeatedly-down` from the tunnel's own give-up transitions. `provider-exhausted` joins
 * with its source and the fixed-template path it needs.
 */
export const PROBLEM_KINDS: Readonly<Record<string, ProblemKind>> = {
  'voice-unreadable': {
    service: 'voice-transcription',
    why: "A voice note came in that I couldn't turn into text, because nothing on this machine can transcribe voice yet.",
  },
  'secret-lost': {
    service: 'bitwarden',
    why: "One of my saved passwords or keys is missing on this machine, and there's no vault holding a copy I could restore it from.",
  },
  'address-repeatedly-down': {
    service: 'tailscale',
    alternate: 'cloudflare-domain',
    why: "My web address went down three times in the last day, and each time it didn't come back on its own, so you couldn't reach me from your phone.",
  },
  'state-loss-risk': {
    service: 'github-state-backup',
    why: "I was just restored from a snapshot kept on this same machine, and there's no copy of my memory and settings anywhere else. If this machine is lost, so is everything I know.",
  },
};

/**
 * The `secret-lost` boot check: where the loaded config still holds a `{ "secret": true }` placeholder after the
 * encrypted store was merged in, a secret the config refers to is missing. Returns the dotted paths (for tests
 * and logs; the paths never reach a message or the ledger). Bounded depth, so a strange config can't stall boot.
 */
export function findUnresolvedSecrets(config: unknown, maxDepth = 8): string[] {
  const found: string[] = [];
  const walk = (v: unknown, at: string, depth: number): void => {
    if (depth > maxDepth || v === null || typeof v !== 'object') return;
    if (!Array.isArray(v) && (v as Record<string, unknown>)['secret'] === true) {
      found.push(at || '(root)');
      return;
    }
    for (const [k, child] of Object.entries(v as Record<string, unknown>)) walk(child, at ? `${at}.${k}` : k, depth + 1);
  };
  walk(config, '', 0);
  return found;
}

export function isProblemKind(kind: string): boolean {
  return Object.prototype.hasOwnProperty.call(PROBLEM_KINDS, kind);
}

/** The services a kind may re-offer. */
export function problemServices(kind: string): string[] {
  const k = PROBLEM_KINDS[kind];
  return k ? [k.service, ...(k.alternate ? [k.alternate] : [])] : [];
}

/**
 * Which service a new problem of this kind re-offers: the kind's first choice, or its alternate once the first is
 * a yes or has already been re-offered for this kind. Null when the alternate is a yes too (nothing left to offer).
 */
export function serviceForProblem(kind: string, rows: readonly ReofferRow[], choice: (service: string) => EffectiveChoice): string | null {
  const k = PROBLEM_KINDS[kind];
  if (!k) return null;
  if (!k.alternate) return k.service;
  const firstSpent = choice(k.service).choice === 'yes' || rows.some((r) => r.state === 'offered' && r.kind === kind && r.service === k.service);
  if (!firstSpent) return k.service;
  return choice(k.alternate).choice === 'yes' ? null : k.alternate;
}

/** `address-repeatedly-down`: this many outages self-heal didn't resolve, within the window, is one problem. */
export const ADDRESS_OUTAGES_THRESHOLD = 3;
export const ADDRESS_OUTAGE_WINDOW_MS = DAY_MS;

/**
 * Adds one outage to the kept times (newest last, at most the threshold kept) and says whether the threshold is
 * now met within the window. Pure, so the per-machine file stays a dumb list.
 */
export function noteOutage(times: readonly number[], nowMs: number): { times: number[]; problem: boolean } {
  const kept = [...times.filter((t) => Number.isFinite(t) && nowMs - t < ADDRESS_OUTAGE_WINDOW_MS && t <= nowMs), nowMs].slice(-ADDRESS_OUTAGES_THRESHOLD);
  const problem = kept.length >= ADDRESS_OUTAGES_THRESHOLD;
  return { times: problem ? [] : kept, problem };
}

/**
 * Turns tunnel lifecycle moves into outages. An outage counts only once the address was seen up (`active` or
 * `relay-active`, or a move leaving one of them when this listener attached late) and the tunnel's self-heal then
 * gives up (`exhausted`). A start where the address never came up is not an outage, so a restart never counts one.
 * After giving up the tunnel retries on its own (exhausted -> starting every 15 min, starting -> exhausted on each
 * failure); those give-ups are the same outage, so one 45-minute outage is one, not three. The next one counts
 * only after the address was up again.
 */
const ADDRESS_UP_STATES: ReadonlySet<string> = new Set(['active', 'relay-active']);
export function outageCounter(onOutage: () => void): (e: { from: string; to: string }) => void {
  let upSinceLastCount = false;
  return (e) => {
    // An intentional stop is not an outage: a restart after it must see the address up again before a give-up counts.
    if (e.to === 'idle') { upSinceLastCount = false; return; }
    if (ADDRESS_UP_STATES.has(e.from)) upSinceLastCount = true;
    if (ADDRESS_UP_STATES.has(e.to)) { upSinceLastCount = true; return; }
    if (e.to === 'exhausted' && e.from !== 'exhausted' && upSinceLastCount) { upSinceLastCount = false; onOutage(); }
  };
}

export interface ReofferFacts {
  choice: (service: string) => EffectiveChoice;
  offer: (service: string) => OfferState;
  /** When the newest delivered offer of this service to this owner was, or null. */
  offeredAt: (service: string) => number | null;
}

export type ReofferDecision =
  | { action: 'resume'; pending: ReofferRow }
  | { action: 'send'; event: ReofferRow }
  | { action: 'none'; why: 'nothing-waiting' | 'daily-cap' };

const ms = (iso: string): number => Date.parse(iso);

/** Delivered re-offers, and reservations still in flight, for an owner. */
export function liveReservations(rows: readonly ReofferRow[], nowMs: number): { delivered: ReofferRow[]; inFlight: ReofferRow[] } {
  const delivered = rows.filter((r) => r.state === 'offered');
  const deliveredRefs = new Set(delivered.map((r) => r.eventRef));
  const inFlight = rows.filter((r) => r.state === 'pending' && !deliveredRefs.has(r.eventRef) && nowMs - ms(r.at) < REOFFER_PENDING_TTL_MS);
  return { delivered, inFlight };
}

/** Why an event may not re-offer now, or null when it may. Exported for the dashboard and tests. */
export function eventBlock(event: ReofferRow, rows: readonly ReofferRow[], catalog: readonly CatalogRow[], facts: ReofferFacts, nowMs: number): string | null {
  const kind = PROBLEM_KINDS[event.kind];
  if (!kind || !problemServices(event.kind).includes(event.service)) return 'unknown-kind';
  const row = catalog.find((r) => r.id === event.service);
  if (!row || !isServiceAvailable(row)) return 'unavailable';
  const at = ms(event.at);
  if (nowMs - at >= EVENT_FRESH_MS) return 'stale';
  const choice = facts.choice(event.service);
  if (choice.choice === 'no') {
    if (choice.at === null || at <= ms(choice.at)) return 'before-the-no';
  } else if (choice.choice === 'unset' && facts.offer(event.service) === 'offered') {
    const offeredAt = facts.offeredAt(event.service);
    if (offeredAt === null || at <= offeredAt) return 'before-the-offer';
  } else {
    return 'not-refused';
  }
  const { delivered, inFlight } = liveReservations(rows, nowMs);
  if (inFlight.some((r) => r.eventRef === event.eventId)) return 'in-flight';
  const same = delivered.filter((r) => r.kind === event.kind && r.service === event.service);
  if (same.length) {
    const last = Math.max(...same.map((r) => ms(r.at)));
    if (at <= last) return 'spent';
    if (at < last + cooloffMs(same.length)) return 'cool-off';
  }
  return null;
}

/** Why a reservation may no longer be sent, or null when it may: an answer given after it was made ends it. */
export function pendingBlock(pending: ReofferRow, facts: ReofferFacts): string | null {
  const choice = facts.choice(pending.service);
  if (choice.choice === 'unset') return null;
  if (choice.choice === 'yes') return 'not-refused';
  // Only a no known to be older leaves the retry standing: an unreadable time counts as a newer answer.
  return choice.at !== null && ms(choice.at) < ms(pending.at) ? null : 'before-the-no';
}

/**
 * What the lease holder does now for one owner: resend a reservation still in flight, send the oldest eligible
 * problem, or nothing. `rows` are this owner's re-offer rows.
 */
export function nextReoffer(rows: readonly ReofferRow[], catalog: readonly CatalogRow[], facts: ReofferFacts, nowMs: number): ReofferDecision {
  const { delivered, inFlight } = liveReservations(rows, nowMs);
  // One that was answered since is left to expire; its problem is older than the answer, so it can't ask again either.
  const resumable = inFlight.filter((r) => pendingBlock(r, facts) === null);
  if (resumable.length) {
    return { action: 'resume', pending: [...resumable].sort((a, b) => ms(a.at) - ms(b.at))[0]! };
  }
  const events = rows.filter((r) => r.state === 'event').sort((a, b) => ms(a.at) - ms(b.at) || (a.eventId < b.eventId ? -1 : 1));
  const eligible = events.find((e) => eventBlock(e, rows, catalog, facts, nowMs) === null);
  if (!eligible) return { action: 'none', why: 'nothing-waiting' };
  if (delivered.some((r) => nowMs - ms(r.at) < REOFFER_DAILY_WINDOW_MS)) return { action: 'none', why: 'daily-cap' };
  return { action: 'send', event: eligible };
}

/** True when a fresh event of this kind is already waiting, so another sighting adds nothing. */
export function isDuplicateEvent(rows: readonly ReofferRow[], kind: string, nowMs: number): boolean {
  return rows.some((r) => r.state === 'event' && r.kind === kind && nowMs - ms(r.at) < EVENT_DEDUPE_MS);
}

/**
 * The re-offer message: why now, from the kind's fixed words; the service's facts; how to say yes; and that a no
 * stands with nothing to do. No buttons: the choice is already made, and a re-offer never changes it.
 */
export function renderReoffer(kind: string, row: CatalogRow, opts: { linkBase: string | null; choice: EffectiveChoice['choice']; deliveredBefore: number; voiceInstallable?: boolean }): string {
  const problem = PROBLEM_KINDS[kind];
  if (!problem) throw new Error(`recommended-services: no template for problem kind ${kind}`);
  if (kind === 'voice-unreadable') {
    // The free way on this computer, never a provider with its price. After a no it is an answer, not an offer.
    if (opts.choice === 'no') return `I can't read voice notes yet. Please write it to me, or say "set up voice notes".`;
    return opts.voiceInstallable
      ? `I couldn't read your voice note. I can set up transcription for free on this computer without sending your audio to another service. Say "set up voice notes" to start. I'll tell you the download size first. Say "other ways" to see alternatives.`
      : `I couldn't read your voice note. Say "set up voice notes" and I'll check what this computer needs.`;
  }
  const earlier = opts.choice === 'no'
    ? `You said no to ${row.name} earlier, and this is the problem it fixes, so I'm asking once more.`
    : `${row.name} was on my list of services, and this is the problem it fixes, so I'm asking once more.`;
  const days = Math.round(cooloffMs(opts.deliveredBefore + 1) / DAY_MS);
  const lines = [
    problem.why,
    earlier,
    '',
    `What you get: ${row.benefit}`,
    `What leaves this machine: ${row.dataLeaves}`,
    `Cost: ${row.cost}`,
    `Account: ${row.account}`,
    '',
    opts.linkBase
      ? `Yes: ${opts.linkBase}/dashboard/service-yes?service=${encodeURIComponent(row.id)} (your PIN)`
      : 'In your dashboard, open Settings, then What I’m allowed to do. Under Outside services, choose Yes or no and confirm with your PIN.',
    `If it's still no, there's nothing to do. Your answer stands, and this problem won't make me ask again for at least ${days} days.`,
  ];
  return lines.join('\n');
}

/** Machine-local observations. Nothing here is a problem event, reservation or delivery. */
type FeatureChange = NonNullable<CatalogRow['materialChanges']>[number]['kind'];
type Change = FeatureChange | 'setup-available' | 'last-peer-lost' | 'second-provider-removed';
type ReviewReason = 'matching-cost' | 'matching-privacy' | 'changed-need' | 'lost-alternative'
  | 'mismatch' | 'unavailable' | 'explicit-shutdown' | 'reason-unspecified';
export interface OfferWatch {
  startedAt?: string;
  displaced?: number;
  gapAt?: string;
  baseline: Record<string, { declinedAt: string; available: boolean; releaseThrough?: number; alternative: boolean | null }>;
  reviews: Array<{ service: string; declinedAt: string; change: Change; reason: ReviewReason; changedAt: string; observedAt: string; wouldOffer: boolean }>;
}

export function parseOfferWatch(raw: string): OfferWatch | null {
  try {
    const data = JSON.parse(raw) as OfferWatch;
    const date = (value: unknown) => typeof value === 'string' && Number.isFinite(ms(value));
    const valid = data && date(data.startedAt) && Number.isSafeInteger(data.displaced) && data.displaced! >= 0
      && (data.gapAt === undefined || date(data.gapAt))
      && data.baseline && typeof data.baseline === 'object' && !Array.isArray(data.baseline)
      && Object.values(data.baseline).every(b => date(b.declinedAt) && typeof b.available === 'boolean'
        && (b.alternative === null || typeof b.alternative === 'boolean') && Number.isFinite(b.releaseThrough))
      && Array.isArray(data.reviews) && data.reviews.every(r => date(r.declinedAt) && date(r.observedAt)
        && date(r.changedAt) && typeof r.service === 'string' && typeof r.wouldOffer === 'boolean'
        && ['lower-cost', 'less-data', 'new-capability', 'simpler-setup', 'setup-available', 'last-peer-lost', 'second-provider-removed'].includes(r.change)
        && ['matching-cost', 'matching-privacy', 'changed-need', 'lost-alternative', 'mismatch', 'unavailable', 'explicit-shutdown', 'reason-unspecified'].includes(r.reason));
    return valid ? data : null;
  } catch { return null; } // @silent-fallback-ok — the caller preserves the damaged file before starting again
}

/** Only compare observed facts. An unknown reading cannot establish that a fallback disappeared. */
export function reviewDeclines(previous: OfferWatch, catalog: readonly CatalogRow[], choice: ReofferFacts['choice'],
  alternative: (service: string) => boolean | null, now: number): OfferWatch {
  const baseline: OfferWatch['baseline'] = {};
  const reviews = previous.reviews.slice();
  const observedAt = new Date(now).toISOString();
  for (const row of catalog) {
    const no = choice(row.id);
    if (no.choice !== 'no' || !no.at || !Number.isFinite(ms(no.at)) || ms(no.at) > now) continue;
    const declinedAt = no.at;
    const available = isServiceAvailable(row);
    const old = previous.baseline[row.id];
    const before = old?.declinedAt === declinedAt ? old : undefined;
    const current = alternative(row.id);
    const releaseThrough = before?.releaseThrough ?? ms(declinedAt);
    const snapshot = { declinedAt, available, alternative: current ?? before?.alternative ?? null, releaseThrough };
    baseline[row.id] = snapshot;
    const record = (change: Change, changedAt: string) => {
      if (reviews.some(r => r.service === row.id && r.declinedAt === declinedAt && r.change === change && r.changedAt === changedAt)) return;
      // A price or privacy refusal needs a change to that specific term. Never infer consent.
      const lost = change === 'last-peer-lost' || change === 'second-provider-removed';
      const reason: ReviewReason = no.shutdown === 'authorized' ? 'explicit-shutdown'
        : !available ? 'unavailable'
        : !no.reason || no.reason === 'none' || no.reason === 'other' ? 'reason-unspecified'
        : no.reason === 'cost' && change === 'lower-cost' ? 'matching-cost'
        : no.reason === 'privacy' && change === 'less-data' ? 'matching-privacy'
        : no.reason === 'have-another' && lost ? 'lost-alternative'
        : no.reason === 'not-needed' && (lost || change === 'new-capability') ? 'changed-need'
        : 'mismatch';
      const wouldOffer = ['matching-cost', 'matching-privacy', 'changed-need', 'lost-alternative'].includes(reason);
      reviews.push({ service: row.id, declinedAt, change, changedAt, observedAt, reason, wouldOffer });
    };
    for (const change of row.materialChanges ?? []) {
      if (ms(change.at) > releaseThrough && ms(change.at) <= now) {
        record(change.kind, change.at);
        snapshot.releaseThrough = Math.max(snapshot.releaseThrough, ms(change.at));
      }
    }
    if (before && !before.available && available) record('setup-available', observedAt);
    if (before?.alternative && current === false) {
      if (row.id === 'github-state-backup') record('last-peer-lost', observedAt);
      if (row.id === 'second-ai-door') record('second-provider-removed', observedAt);
    }
  }
  return { startedAt: previous.startedAt ?? observedAt, displaced: (previous.displaced ?? 0) + Math.max(0, reviews.length - 500),
    gapAt: previous.gapAt, baseline, reviews: reviews.slice(-500) };
}
