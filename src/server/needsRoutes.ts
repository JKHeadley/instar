/**
 * The Needs-you list: one read for every surface (docs/specs/work-front-doors.md, decision 2, §7 stage 1).
 *
 *   GET /needs          the console and the agent (bearer)
 *   GET /mobile/needs   the phone apps and the Mac app (device signature; same answer)
 *
 * Built from exactly what the console's Home counts today: the attention queue (Home's own rule),
 * promises due soon, and every source in `NEED_SOURCES` (dashboard/console/needs-model.js), each read
 * over this server's own loopback with its own token and turned into rows by the console's own pure
 * models. So the console, the phones and the Mac app cannot disagree with each other or with the page
 * a row opens.
 *
 * Filtered per viewer. The owner (bearer, the console, the owner's phone) sees every source. A team
 * person's phone (member or guest) sees only the work board, read as that person, so it shows only
 * cards they may read; every owner-only source is left out for them and named `not-for-viewer`,
 * never "could not check" and never counted.
 *
 * Honest emptiness: `complete` is true only when every source this viewer gets answered (or is
 * switched off). A failed or unreadable source is listed in `couldNotCheck` with a plain label, so a
 * surface can say "could not check <source>" and mark its badge incomplete instead of showing zero.
 *
 * This route is a signal, not an authority: it reads and lists; it never approves, hides or changes
 * anything. Every row's action opens the source's own page, where the existing authorization applies.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Request, Response, Router } from 'express';
import { ownerOrBearer } from './mobileCapacityRoutes.js';
import { deviceAdmissionIdentity, devicePersonOf, principalOf, DEVICE_ALLOWLIST } from './mobilePairingRoutes.js';
import { tierAtLeast } from '../permissions/TeamAccess.js';
import { scrubSecrets } from '../monitoring/scrubSecrets.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { operatorError } from '../core/storageMachineName.js';
import { withdrawOwnerNeedsAsk, type OwnerNeedsWithdrawalJournal } from '../core/OwnerNeedsWithdrawal.js';
import { admitOwnerNeedsCard, ownerNeedsPresentation, OWNER_NEEDS_DETAIL_PRESENTATIONS, type OwnerNeedsAction, type OwnerNeedsActionKind, type OwnerNeedsCandidate, type OwnerNeedsDetail, type OwnerNeedsPresentation } from '../core/OwnerNeedsCardAdmission.js';

export const NEEDS_SCHEMA_VERSION = 1;
/** The owner read's in-place contract (needs-you-owner-source-adapters §1): only this header gets schema 2. */
export const NEEDS_CONTRACT_V2 = 'in-place-v2';
/** The parser hint on a schema 2 row kept exactly as today (its existing link action). */
export const NEEDS_LEGACY_PARSER = 'legacy-v1';
/** One answer is shared by every caller for this long (the phones, the console and the Mac app poll). */
export const NEEDS_CACHE_MS = 10_000;
/** The most rows one answer carries; the count still counts them all. */
export const NEEDS_MAX_ITEMS = 100;
/** How many of this server's own routes the read asks at once. */
export const NEEDS_MAX_CONCURRENT_READS = 6;
/** Each self-read's own deadline (the console's MIN_TIMEOUT_MS). */
export const NEEDS_READ_TIMEOUT_MS = 20_000;
/** A source whose read failed keeps its last good rows this long (the console's own grace). */
export const NEEDS_GRACE_MS = 120_000;
/** Schema 2 keeps a grace copy per owner principal; at most this many principals (oldest dropped first). */
export const NEEDS_GRACE_PRINCIPALS = 32;
const TITLE_MAX = 200;
const DETAIL_MAX = 400;

type Rec = Record<string, unknown>;
/** One of this server's own routes, read with its own token; status 0 = no answer at all. */
export interface NeedsSelfRead { status: number; body: unknown }

/** Plain words for "could not check <source>", by NEED_SOURCES id (plus the two Home reads). */
export const NEED_SOURCE_LABELS: Record<string, string> = {
  attention: 'the attention queue',
  promises: 'promises waiting on you',
  health: 'the agent’s health',
  repos: 'repositories with no copy anywhere else',
  merging: 'pull request merging',
  'shipping-approvals': 'pull requests waiting for approval',
  feedback: 'the feedback queue',
  accounts: 'accounts and sign-ins',
  agents: 'other agents',
  approvals: 'permission requests',
  'trust-requests': 'changes waiting for approval',
  plans: 'plans',
  'chief-of-staff': 'the Chief of Staff',
  workBoard: 'the work board',
  secrets: 'passwords and keys',
  spending: 'spending',
  'skill-learning-proposals': 'learned skills',
  'learned-pending': 'skills waiting for your OK',
  context: 'conversation summaries',
  'document-decisions': 'documents waiting for your decision',
};

/**
 * Multi-machine posture of every source (spec §4.5): any one machine must return the person's full
 * list from its own replicas or its own merged read. A source that is machine-local says why, and
 * whether that can hide a need that lives on another machine.
 */
export const NEED_SOURCE_POSTURE: Record<string, { posture: 'replicated' | 'pool-merged' | 'lease-holder' | 'machine-local'; why: string }> = {
  attention: { posture: 'pool-merged', why: 'read with scope=pool: every online machine answers, and one that did not is named.' },
  promises: { posture: 'replicated', why: 'CommitmentsSync replicas merged on read (scope=mesh), each with its age.' },
  repos: { posture: 'pool-merged', why: 'read with scope=pool: each machine answers live, an unreachable one from its replicated owned-repo records, else it is named unknown.' },
  health: { posture: 'machine-local', why: 'by design: the health of the machine answering (mobile-health-issues.md); the phone asks every machine it can reach.' },
  merging: { posture: 'machine-local', why: 'the merge watcher works on the lease holder; a non-holder shows its own snapshot (green-pr-automerge-enforcement.md).' },
  'shipping-approvals': { posture: 'machine-local', why: 'as merging.' },
  feedback: { posture: 'machine-local', why: 'read only where the merge watcher answers (maintainer agents), exactly as Home; the two authority proposals read the local drain copy.' },
  accounts: { posture: 'pool-merged', why: 'read with scope=pool; sign-in repair stays on the machine with the browser (hardware-bound).' },
  agents: { posture: 'machine-local', why: 'pending pairings and invites are tied to the relay holder and its in-memory secret (threadline-standalone-pairing.md).' },
  'trust-requests': { posture: 'replicated', why: 'trustJourney request records replicate to every machine; current app eligibility is read only on the serving holder and is unknown elsewhere.' },
  approvals: { posture: 'machine-local', why: 'by design (OPERATOR-AUTHORIZATION-REQUEST-SPEC FD-6): the grant lands on the holder; its pending-approval item reaches every machine through the pooled attention read.' },
  plans: { posture: 'machine-local', why: 'initiatives replicate only where git-sync carries them; blockers are local until their replicated store is built.' },
  'chief-of-staff': { posture: 'replicated', why: 'chief-of-staff-record journal replicates to every peer.' },
  workBoard: { posture: 'replicated', why: 'work-card-record journal replicates; a machine that is behind says so.' },
  secrets: { posture: 'machine-local', why: 'by design: pending secret requests live in memory only and never touch disk (SecretDrop).' },
  spending: { posture: 'machine-local', why: 'by design: money is single-writer on one PIN-designated machine (physical-credential-locality).' },
  'skill-learning-proposals': { posture: 'replicated', why: 'git-synced skills and ledgers; each machine builds its own status from them.' },
  'learned-pending': { posture: 'replicated', why: 'as skill-learning-proposals.' },
  context: { posture: 'machine-local', why: 'by design: one watcher per machine, acting on the topics that machine owns.' },
  'document-decisions': { posture: 'replicated', why: 'document rows replicate to every machine; a machine that is behind on a document shows its own fold (document-decisions §6).' },
};

export type NeedsViewerRole = 'owner' | 'member' | 'guest' | 'team' | 'msp';

export interface NeedItem {
  id: string;
  title: string;
  /** Why this needs the person (the row's own reason, or the source's). */
  why: string;
  /** Schema 1: a string or null. Schema 2: a typed object for the presentations that carry one (§3). */
  detail: string | null | OwnerNeedsDetail;
  tone: 'bad' | 'attn' | 'unknown';
  source: string;
  sourceLabel: string;
  /** href = a console hash (or /dashboard path); topic = a conversation; attention = the attention topic; promise = a promise. */
  action: { kind: 'href'; href: string } | { kind: 'topic'; topicId: number } | { kind: 'attention' } | { kind: 'promise'; id: string; origin: string | null }
    | { kind: 'action-approval'; purpose: string; actionKey: string } | OwnerNeedsAction;
  /** Present only for admitted in-place owner requests. */
  ownerAction?: OwnerNeedsActionKind;
  /** Schema 2: the reviewed presentation key of an admitted row. */
  presentation?: OwnerNeedsPresentation;
  /** Schema 2: an admitted instructions row's reviewed template key (outside its two-key action). */
  template?: string;
  /** Schema 2: a row kept exactly as today, with its existing action, and how to parse it. */
  legacy?: true;
  parser?: typeof NEEDS_LEGACY_PARSER;
  /** Schema 2: a legacy attention row's raw attention item id, so a phone opens its own attention panel. */
  askId?: string;
  refs: string[];
  /**
   * The work-board card that stands in for this item (docs/specs/work-board-cards-appear.md §3): the row keeps its
   * own words and action; the card is one tap away. Additive and optional: a reader that does not know it shows the row.
   */
  card?: { id: string; href: string; label: string };
  /**
   * When the item IS its card (the Chief of Staff's wait card, needs-one-list), `action` opens the card and this is the
   * source's own page (the project conversation), one tap away. Additive and optional: a reader that does not know it
   * opens the card, which links on to the project.
   */
  alsoOpens?: { href: string; label: string };
}

export interface NeedsAnswer {
  schemaVersion: number;
  generatedAt: string;
  machineId: string | null;
  agent: { name: string | null };
  viewer: { role: NeedsViewerRole; appBuild?: string };
  count: number;
  /** Agent work or rows without a declared owner action, before pagination. */
  divertedCount?: number;
  /** Known owner approvals whose source could not confirm whether they can still be acted on. */
  couldNotCheckApprovalCount?: number;
  complete: boolean;
  items: NeedItem[];
  truncated: boolean;
  continuation?: { start: number; previousCursor: string | null; nextCursor: string | null };
  /** posture: where this source's answer comes from when the agent runs on several machines (spec §4.5). */
  sources: Array<{ id: string; label: string; state: 'ok' | 'off' | 'failed' | 'not-for-viewer'; posture?: string }>;
  couldNotCheck: string[];
  notes: string[];
}

export interface NeedsDeps {
  /** GET one of this server's own routes with its own token. */
  read: (path: string) => Promise<NeedsSelfRead>;
  bearerOk: (req: Request) => boolean;
  /** The work board read as this request's caller (a team person sees only their cards). */
  boardFor: (req: Request) => NeedsSelfRead;
  appBuildFor?: (deviceId: string) => string | undefined;
  /** Where the console's models live (`<package>/dashboard/console`). */
  consoleDir?: string;
  agentName: () => string | null;
  machineId: () => string | null;
  now?: () => number;
  /**
   * The owner-admission gate's source provider (needs-you-owner-source-adapters §1). Absent = the flag is off.
   * A candidate admits in place (schema 2); `undefined` hides the row (proven agent work, finished, or a known
   * non-ask); `{ legacy: true }` keeps it exactly as today. Called with no request for the schema 1 noise filter,
   * which needs only whether a row is hidden.
   */
  ownerCardCandidate?: (item: NeedItem, request?: Request, context?: OwnerNeedsSourceContext) => OwnerNeedsSourceResult | Promise<OwnerNeedsSourceResult>;
  /** The owner-approved sensitive actions waiting on the owner (in-process registry); null = the feature is off here. */
  pendingActionApprovals?: () => ReadonlyArray<{ purpose: string; actionKey: string; title: string; why: string }> | null;
  /** Must resolve strict coordinator authority from the request, never from submitted fields. */
  withdrawalJournalFor?: (req: Request) => Promise<OwnerNeedsWithdrawalJournal | null>;
}

export type OwnerNeedsSourceResult = OwnerNeedsCandidate | { legacy: true } | undefined;
/** What the provider may read besides the item: its raw row and this read's other source rows (§4). */
export interface OwnerNeedsSourceContext {
  row: Record<string, unknown>;
  rows: ReadonlyArray<{ row: Record<string, unknown>; source: string }>;
  /**
   * The reads each source made on THIS call, by source id, in the console's result shape (§4: "the source results this
   * read already fetched"). Only sources built from a good read on this call appear: a grace copy never does.
   */
  results?: Readonly<Record<string, Readonly<Record<string, Rec>>>>;
}
const isLegacyResult = (r: OwnerNeedsSourceResult): r is { legacy: true } => !!r && (r as { legacy?: unknown }).legacy === true;

/** The console directory next to this file, in both the source and the built layout. */
export function resolveConsoleDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const up of [['..', '..'], ['..', '..', '..']]) {
    const dir = path.resolve(here, ...up, 'dashboard', 'console');
    if (fs.existsSync(path.join(dir, 'needs-model.js'))) return dir;
  }
  return path.resolve(here, '..', '..', 'dashboard', 'console');
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface ConsoleModels { needs: any; home: any }
const modelCache = new Map<string, Promise<ConsoleModels>>();
function loadModels(dir: string): Promise<ConsoleModels> {
  let p = modelCache.get(dir);
  if (!p) {
    p = Promise.all([
      import(pathToFileURL(path.join(dir, 'needs-model.js')).href),
      import(pathToFileURL(path.join(dir, 'home-model.js')).href),
    ]).then(([needs, home]) => ({ needs, home }));
    p.catch(() => modelCache.delete(dir)); // @silent-fallback-ok — a failed load is retried next read; the caller still gets the rejection
    modelCache.set(dir, p);
  }
  return p;
}

/** The console's read result shape (console.js getOnce), from a self-read. */
export function consoleResult(r: NeedsSelfRead): Rec {
  // A 503 that says the feature is still starting (or not ready) is not "off": the list must not read it as nothing waiting.
  if (r.status === 503) {
    const err = String(((r.body && typeof r.body === 'object' ? (r.body as Rec).error : '') ?? '')) + ' ' + String(((r.body && typeof r.body === 'object' ? (r.body as Rec).reason : '') ?? ''));
    // A 503 that says it is disabled ("enabled is false", "disabled", "off") is off, whatever else it says.
    if (/enabled[^a-z]{0,3}(is[ -])?false|disabled|switched off|not enabled|\boff\b/i.test(err)) return { ok: false, reason: 'switched off on this agent' };
    return /starting|not[ -]?(yet[ -])?(ready|initiali[sz]ed|constructed)|warming/i.test(err) ? { ok: false, reason: 'still starting' } : { ok: false, reason: 'switched off on this agent' };
  }
  if (r.status === 0) return { ok: false, reason: 'the server could not be reached' };
  if (r.status < 200 || r.status >= 300) return { ok: false, reason: `the server answered ${r.status}` };
  if (r.body === null || r.body === undefined) return { ok: false, reason: 'the answer was not readable' };
  return { ok: true, data: r.body };
}

/** Free text for any screen: secrets scrubbed, whitespace folded, length capped. */
function clean(v: unknown, max: number): string {
  const s = typeof v === 'string' ? v : v == null ? '' : String(v);
  // Fold whitespace before scrubbing, so a secret split by a long run of spaces is still whole when scrubbed.
  const folded = s.slice(0, (max + 2048) * 4).replace(/\s+/g, ' ').slice(0, max + 2048);
  const scrubbed = scrubSecrets(folded).trim();
  return scrubbed.length > max ? `${scrubbed.slice(0, max - 1).trimEnd()}…` : scrubbed;
}

async function boundedAll<T>(tasks: Array<() => Promise<T>>, limit: number): Promise<T[]> {
  const out: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}

const DEFAULT_WHY: Record<string, string> = {
  attention: 'Raised for you in the attention queue.',
  promises: 'A promise that waits on you and is due soon.',
  workBoard: 'This card is waiting on you.',
  'document-decisions': 'A document asks for your decision. Decide on your phone.',
};

function toItem(row: Rec, source: string): NeedItem {
  const a = (row.action && typeof row.action === 'object' ? row.action : {}) as Rec;
  let action: NeedItem['action'];
  if (a.kind === 'topic' && Number.isFinite(Number(a.topicId))) action = { kind: 'topic', topicId: Number(a.topicId) };
  else if (a.kind === 'promise' && typeof a.id === 'string') action = { kind: 'promise', id: a.id, origin: typeof a.origin === 'string' ? a.origin : null };
  else if (a.kind === 'href' && typeof a.href === 'string' && /^(#\/|\/dashboard\/|\/docs\/[0-9a-f-]{36}$)/.test(a.href)) action = { kind: 'href', href: a.href };
  // A pending owner-approved action keeps its typed action, so the phone's Face ID card survives (appendix).
  // The exact server-written pair the phone signs, never shortened (the challenge route looks it up exactly).
  else if (a.kind === 'action-approval' && typeof a.purpose === 'string' && typeof a.actionKey === 'string'
    && a.purpose.length > 0 && a.purpose.length <= 120 && a.actionKey.length > 0 && a.actionKey.length <= 512) action = { kind: 'action-approval', purpose: a.purpose, actionKey: a.actionKey };
  else action = { kind: 'attention' };
  const sub = clean(row.sub, DETAIL_MAX);
  const detail = clean(row.detail, DETAIL_MAX);
  return {
    // An action-approval row's id is its exact pair, so two keys sharing a long prefix stay two rows.
    id: action.kind === 'action-approval' ? `approval:${action.purpose}:${action.actionKey}` : clean(row.key, 240) || `${source}:${clean(row.main, 80)}`,
    title: clean(row.main, TITLE_MAX) || 'Something needs you',
    why: sub || DEFAULT_WHY[source] || `From ${NEED_SOURCE_LABELS[source] || STRICT_SOURCE_LABELS[source] || source}.`,
    detail: detail || null,
    tone: row.tone === 'bad' ? 'bad' : row.tone === 'unknown' ? 'unknown' : 'attn',
    source,
    sourceLabel: NEED_SOURCE_LABELS[source] || STRICT_SOURCE_LABELS[source] || source,
    action,
    refs: Array.isArray(row.refs) ? row.refs.filter((x): x is string => typeof x === 'string').slice(0, 8).map((x) => clean(x, 80)) : [],
    ...cardOf(row.card),
    ...alsoOpensOf(row.alsoOpens),
  };
}

/** The same href rule as an item's own action (a console hash or a dashboard path), so it can never point outside. */
function alsoOpensOf(a: unknown): { alsoOpens?: NeedItem['alsoOpens'] } {
  if (!a || typeof a !== 'object') return {};
  const r = a as Rec;
  if (typeof r.href !== 'string' || !/^(#\/|\/dashboard\/)/.test(r.href)) return {};
  return { alsoOpens: { href: r.href, label: clean(r.label, 80) || 'Open the project conversation' } };
}

function cardOf(c: unknown): { card?: NeedItem['card'] } {
  if (!c || typeof c !== 'object') return {};
  const r = c as Rec;
  if (typeof r.id !== 'string' || !/^wc_[0-9a-f]{16}$/.test(r.id) || typeof r.href !== 'string' || !/^#\/work\/board\?card=/.test(r.href)) return {};
  return { card: { id: r.id, href: r.href, label: clean(r.label, 80) || 'Has a card on the work board' } };
}

/**
 * Which list an owner read builds (needs-you-owner-source-adapters §1). `v1` (an `in-place-v1` client or no header):
 * schema 1, today's list minus proven non-asks when the gate is on. `v2` (`in-place-v2`): schema 2 when the gate is on.
 * With the gate off every client gets today's list.
 */
export type NeedsContract = 'v1' | 'v2';

export interface NeedsComposer {
  /** The owner's full list (every source). */
  owner: (request?: Request, contract?: NeedsContract) => Promise<Omit<NeedsAnswer, 'viewer'>>;
  /** A team person's list: their work board only. */
  team: (board: NeedsSelfRead | null) => Promise<Omit<NeedsAnswer, 'viewer'>>;
}

type Composed = Omit<NeedsAnswer, 'viewer'>;
type ComposerDeps = Pick<NeedsDeps, 'read' | 'consoleDir' | 'agentName' | 'machineId' | 'now' | 'ownerCardCandidate' | 'pendingActionApprovals'>;
/** legacy: the gate is off. filtered: schema 1 with proven non-asks removed. strict: schema 2. */
type ComposeMode = 'legacy' | 'filtered' | 'strict';

/** Sources only schema 2 carries; their labels stay out of NEED_SOURCE_LABELS so schema 1 and team answers are unchanged. */
const STRICT_SOURCE_LABELS: Record<string, string> = { 'action-approvals': 'actions waiting for your approval' };
/** Sources whose own row flag `ownerAction: false` already proves agent work (the composer floor, before any provider). */
// accounts: a pool repair episode describes operations, not an authenticated request to this owner (#3887); the console
// marks every sign-in row `ownerAction: false` and agents repair it.
const AGENT_WORK_FLAG_SOURCES = new Set(['workBoard', 'repos', 'context', 'health', 'accounts']);
/** The floor alone, for a grace copy: the row's own stored flag is a known negative, so it needs no fresh read. */
const flaggedAgentWork = (source: string, row: Rec): boolean => AGENT_WORK_FLAG_SOURCES.has(source) && row.ownerAction === false;

function page(answer: Composed, start: number): Composed {
  return { ...answer, items: answer.items.slice(start, start + NEEDS_MAX_ITEMS) };
}

/**
 * One row per card (needs-you-owner-source-adapters §6), schema 2: a Chief of Staff "waiting on you" row is dropped only
 * after the Chief of Staff's own wait card was classified and survives in this same list (admitted or kept as today) AND
 * both name the same wait episode. A card that lags a new episode, a missing episode on either side, or a card that was
 * hidden leaves the Chief of Staff row as today. Not a hide: the card row carries the same ask.
 */
function suppressCoveredWaits(items: NeedItem[], shownRows: Map<NeedItem, { row: Rec; source: string; grace?: true }>): void {
  const cardEpisodes = new Set<string>();
  for (const it of items) {
    const from = shownRows.get(it);
    if (!from || from.source !== 'workBoard') continue;
    // A grace copy was never classified on this read, so it never stands in for a current Chief of Staff row.
    if (from.grace) continue;
    const b = from.row.board && typeof from.row.board === 'object' ? from.row.board as Rec : null;
    if (!b || b.serverOwned !== true || typeof b.waitEpisode !== 'string' || !Array.isArray(b.covers)) continue;
    for (const k of b.covers) if (typeof k === 'string' && k.startsWith('cos:waiting:')) cardEpisodes.add(`${k}|${b.waitEpisode}`);
  }
  if (!cardEpisodes.size) return;
  for (let i = items.length - 1; i >= 0; i--) {
    const from = shownRows.get(items[i]);
    if (!from || from.source !== 'chief-of-staff') continue;
    // A grace copy stays as today: it is never removed on another row's evidence.
    if (from.grace) continue;
    // The row key is the cover key with the composer's `need:` prefix.
    const key = typeof from.row.key === 'string' ? from.row.key.replace(/^need:/, '') : '';
    if (!key.startsWith('cos:waiting:') || typeof from.row.waitEpisode !== 'string') continue;
    if (cardEpisodes.has(`${key}|${from.row.waitEpisode}`)) items.splice(i, 1);
  }
}

/** Direct callers receive the same bounded first page as before. */
export function createNeedsComposer(deps: ComposerDeps): NeedsComposer {
  const full = createFullComposer(deps);
  return {
    owner: async (request, contract) => page(await full.owner(request, contract), 0),
    team: async (board) => page(await full.team(board), 0),
  };
}

function createFullComposer(deps: ComposerDeps): NeedsComposer {
  const now = () => (deps.now ? deps.now() : Date.now());
  const dir = deps.consoleDir ?? resolveConsoleDir();
  // Kept across reads so a failed source keeps its last good rows for the grace period (needs-model.js).
  const legacyKnown: Record<string, Rec> = {};
  // Schema 2's own last good raw rows (its rows differ from schema 1's), per owner principal (§4), so a source whose
  // read fails after a good read keeps its rows for the same grace period: served as legacy rows only, never admitted
  // (no real ask is lost). Each read works in its own store; only a built source's rows are committed back here, newest
  // read wins, so overlapping reads never see each other's results.
  // Per source: its last good rows, or a deletion marker (`rows: null`) when a read found it is not a source any more.
  // `seq` is the read's start order, so a slower, older read never overwrites or revives what a newer read wrote.
  const strictLastGood = new Map<string, Map<string, { rows: Rec[] | null; rowsAt: number; seq: number }>>();
  let strictReadSeq = 0;
  /** Schema 2 reads in flight per principal: such a principal's ordering state is never evicted. */
  const strictInFlight = new Map<string, number>();
  /**
   * Bounded: past NEEDS_GRACE_PRINCIPALS, drop (idle longest first) only principals with no read in flight and no live
   * grace rows. Principals with live rows or a read in flight are kept even past the cap: they are owner principals
   * active in the last two minutes. Run after each commit and again when a read stops being in flight.
   */
  const sweepStrictGrace = (t: number) => {
    if (strictLastGood.size <= NEEDS_GRACE_PRINCIPALS) return;
    const live = (m: Map<string, { rows: Rec[] | null; rowsAt: number }>) => [...m.values()].some((g) => !!g.rows && g.rows.length > 0 && t - g.rowsAt <= NEEDS_GRACE_MS);
    for (const [k, m] of strictLastGood) if (strictLastGood.size > NEEDS_GRACE_PRINCIPALS && !strictInFlight.has(k) && !live(m)) strictLastGood.delete(k);
  };
  const strictPrincipal = (req?: Request): string => {
    if (!req) return 'direct';
    const device = deviceAdmissionIdentity(req);
    return JSON.stringify([device?.keyHash ?? null, devicePersonOf(req)?.userId ?? null]);
  };
  const base = () => ({ schemaVersion: NEEDS_SCHEMA_VERSION, generatedAt: new Date(now()).toISOString(), machineId: deps.machineId(), agent: { name: deps.agentName() } });

  /** The provider's verdict for one source row, behind the composer's own agent-work floor. */
  const classify = async (it: NeedItem, row: Rec, source: string, request: Request | undefined, rows: ReadonlyArray<{ row: Rec; source: string }>, results?: OwnerNeedsSourceContext['results']): Promise<OwnerNeedsSourceResult> => {
    if (flaggedAgentWork(source, row)) return undefined;
    return deps.ownerCardCandidate!(it, request, { row, rows, ...(results ? { results } : {}) });
  };

  const finish = async (rows: Array<{ row: Rec; source: string; grace?: true }>, sources: NeedsAnswer['sources'], notes: string[], mode: ComposeMode = 'legacy', request?: Request, providerFailed = new Set<string>(), results?: OwnerNeedsSourceContext['results']) => {
    const seen = new Set<string>();
    const ids = new Set<string>();
    const items: NeedItem[] = [];
    const heldRows = new Set<string>();
    const divertedRows = new Set<string>();
    const unavailableApprovals = new Set<string>();
    /** The source row behind each shown schema 2 item (the one-row-per-card pass reads it). */
    const shownRows = new Map<NeedItem, { row: Rec; source: string; grace?: true }>();
    // Row ids are unique across the whole schema 2 list (Apple app contract); a clash keeps both rows.
    const push = (item: NeedItem, from?: { row: Rec; source: string; grace?: true }) => {
      let id = item.id;
      if (mode === 'strict') for (let n = 2; ids.has(id); n++) id = `${item.id}#${item.source}${n > 2 ? n : ''}`;
      ids.add(id);
      const shown = id === item.id ? item : { ...item, id };
      items.push(shown);
      if (from) shownRows.set(shown, from);
    };
    const keepAsToday = (it: NeedItem, row: Rec, grace?: true) => {
      seen.add(JSON.stringify([it.source, it.id]));
      const askId = it.source === 'attention' && typeof row.askId === 'string' && row.askId.length > 0 && row.askId.length <= 200 ? row.askId : null;
      push({ ...it, legacy: true, parser: NEEDS_LEGACY_PARSER, ...(askId ? { askId } : {}) }, { row, source: it.source, ...(grace ? { grace } : {}) });
    };
    // What a provider may read as "this read's other rows" (§4): never a grace copy, which cannot be verified now.
    const contextRows = rows.filter((r) => !r.grace).map(({ row, source }) => ({ row, source }));
    for (const { row, source, grace } of rows) {
      const it = toItem(row, source);
      const rowKey = mode === 'strict' ? JSON.stringify([source, it.id]) : it.id;
      if (seen.has(rowKey)) continue;
      if (mode !== 'strict') { seen.add(rowKey); push(it); continue; }
      // A failed source's last good row (grace copy): kept exactly as today with its link, never admitted. Only the
      // composer floor applies: a row its own source flagged as agent work stays hidden while that source is failing.
      if (grace) { if (flaggedAgentWork(source, row)) { divertedRows.add(rowKey); continue; } keepAsToday(it, row, grace); continue; }
      // Only a shown row claims its key: a later copy of a held or hidden row is still decided on its own.
      let result: OwnerNeedsSourceResult;
      // A provider that cannot answer leaves the row as today: unsure never hides (§1).
      try { result = await classify(it, row, source, request, contextRows, results); } catch { providerFailed.add(source); keepAsToday(it, row); continue; }
      if (result === undefined) { divertedRows.add(rowKey); continue; }
      if (isLegacyResult(result) || result === null) { keepAsToday(it, row); continue; }
      const candidate = result;
      const admitted = admitOwnerNeedsCard(candidate);
      if (admitted.disposition === 'hold') {
        // Unknown is not "no": a source that cannot confirm its ask right now, or whose owner dependency is unknown,
        // keeps today's row and link (§1). A resolved or withdrawn request (request-unavailable) is gone; an adapter
        // that declares a link or an invalid action is held as before (a migrated source never falls back to a link).
        if (admitted.reason === 'source-unavailable' || admitted.reason === 'owner-dependency-unknown') {
          if (admitted.reason === 'source-unavailable' && candidate.ownerAction === 'approve') unavailableApprovals.add(rowKey);
          keepAsToday(it, row);
          continue;
        }
        if (!candidate.ownerAction) divertedRows.add(rowKey);
        if (admitted.reason !== 'request-unavailable' && candidate.responsibility === 'owner-required') heldRows.add(rowKey);
        continue;
      }
      if (admitted.disposition === 'route-to-agent') { divertedRows.add(rowKey); continue; }
      if (admitted.disposition !== 'show') continue;
      const presentation = ownerNeedsPresentation(candidate.presentation, admitted.action.kind);
      if (!presentation) { heldRows.add(rowKey); continue; }
      const wantsDetail = OWNER_NEEDS_DETAIL_PRESENTATIONS.has(presentation.key);
      // A presentation that must show the owner what they act on, without that detail, stays as today.
      if (wantsDetail && !candidate.detail) { keepAsToday(it, row); continue; }
      const { card: _card, alsoOpens: _alsoOpens, ...plain } = it;
      const { action, ownerAction } = admitted;
      seen.add(rowKey);
      // An instructions row names its reviewed template beside the two-key action (appendix).
      const template = action.kind === 'instructions' ? admitted.template : undefined;
      push({ ...plain, presentation: presentation.key, ...(template ? { template } : {}), title: presentation.title, why: presentation.why, detail: wantsDetail ? candidate.detail! : presentation.detail, ownerAction, action }, { row, source });
    }
    if (mode === 'strict') suppressCoveredWaits(items, shownRows);
    sources = sources.map((s) => (providerFailed.has(s.id) && s.state === 'ok' ? { ...s, state: 'failed' } : s));
    const couldNotCheck = sources.filter((s) => s.state === 'failed').map((s) => s.label);
    const held = heldRows.size > 0;
    const divertedCount = divertedRows.size;
    const couldNotCheckApprovalCount = unavailableApprovals.size;
    if (held) couldNotCheck.push('some requests that are temporarily unavailable');
    const ownerNotes = [...notes];
    if (held) ownerNotes.push('Some requests are temporarily unavailable.');
    if (couldNotCheckApprovalCount) ownerNotes.push(couldNotCheckApprovalCount === 1
      ? "Couldn't check one approval." : `Couldn't check ${couldNotCheckApprovalCount} approvals.`);
    const withPosture = sources.map((s) => (NEED_SOURCE_POSTURE[s.id] ? { ...s, posture: NEED_SOURCE_POSTURE[s.id].posture } : s));
    return { ...base(), ...(mode === 'strict' ? { schemaVersion: 2, divertedCount, couldNotCheckApprovalCount } : {}), count: items.length, complete: couldNotCheck.length === 0, items, truncated: items.length > NEEDS_MAX_ITEMS, sources: withPosture, couldNotCheck, notes: ownerNotes };
  };

  const owner = async (request?: Request, contract?: NeedsContract) => {
    const mode: ComposeMode = !deps.ownerCardCandidate ? 'legacy' : (contract ?? 'v2') === 'v2' ? 'strict' : 'filtered';
    if (mode !== 'strict') return compose(mode, request);
    const principalKey = strictPrincipal(request);
    strictInFlight.set(principalKey, (strictInFlight.get(principalKey) ?? 0) + 1);
    try { return await compose(mode, request, principalKey, ++strictReadSeq); } finally {
      const n = (strictInFlight.get(principalKey) ?? 1) - 1;
      if (n > 0) strictInFlight.set(principalKey, n); else { strictInFlight.delete(principalKey); sweepStrictGrace(now()); }
    }
  };

  const compose = async (mode: ComposeMode, request?: Request, principalKey = '', seq = 0) => {
    const strict = mode === 'strict';
    const known = strict ? {} as Record<string, Rec> : legacyKnown;
    const { needs: N, home: H } = await loadModels(dir);
    const t = now();
    const cache = new Map<string, Promise<Rec>>();
    const get = (p: string) => { let r = cache.get(p); if (!r) { r = deps.read(p).then(consoleResult, () => ({ ok: false, reason: 'the server could not be reached' })); cache.set(p, r); } return r; };
    const readSource = async (s: Rec) => {
      const reads = s.reads as Record<string, string>;
      const keys = Object.keys(reads);
      const vals = await Promise.all(keys.map((k) => get(reads[k])));
      known[s.id as string] = { ...(known[s.id as string] || {}), results: Object.fromEntries(keys.map((k, i) => [k, vals[i]])) };
    };
    const all = N.NEED_SOURCES as Rec[];
    // Unconditional sources and Home's own reads first; a conditional source (`when`) reads the first round's answers.
    const homeReads = ['/attention?scope=pool&status=OPEN', '/commitments?scope=mesh', '/pool'];
    const first = all.filter((s) => !s.when);
    await boundedAll([...homeReads.map((p) => () => get(p).then(() => undefined)), ...first.map((s) => () => readSource(s))], NEEDS_MAX_CONCURRENT_READS);
    const later = all.filter((s) => typeof s.when === 'function' && (s.when as (k: Rec) => boolean)(known));
    await boundedAll(later.map((s) => () => readSource(s)), NEEDS_MAX_CONCURRENT_READS);
    for (const s of all) if (s.when && !later.includes(s)) delete known[s.id as string]; // not read here (not a maintainer's agent): not a source

    // Schema 2 grace: seed this read's own store with the principal's last good rows for each source it read.
    const lastGood = strict ? strictLastGood.get(principalKey) : undefined;
    if (lastGood) {
      // Most recently used last, so eviction drops the principal idle longest.
      strictLastGood.delete(principalKey); strictLastGood.set(principalKey, lastGood);
      for (const [id, g] of lastGood) if (g.rows && t - g.rowsAt <= NEEDS_GRACE_MS && known[id]) known[id] = { ...known[id], rows: g.rows, rowsAt: g.rowsAt };
    }
    let surfaced = N.surfacedNeeds(known, t, NEEDS_GRACE_MS, { raw: strict }) as { rows: Rec[]; pending: string[]; failed: string[]; built: string[] };
    if (strict) {
      const writes: Array<[string, { rows: Rec[] | null; rowsAt: number; seq: number }]> = [];
      for (const s of all) {
        const id = s.id as string;
        if (surfaced.built.includes(id) && Array.isArray(known[id]?.rows)) writes.push([id, { rows: known[id].rows as Rec[], rowsAt: t, seq }]);
        // A conditional source this read did not ask about is not a source any more (schema 1 drops its history too).
        else if (s.when && !later.includes(s)) writes.push([id, { rows: null, rowsAt: t, seq }]);
      }
      // Every write is recorded, an empty result and a deletion marker included, so an older read in flight can never
      // publish rows a newer read found gone; per source, the newest read wins.
      let store = strictLastGood.get(principalKey);
      if (!store && writes.length) { store = new Map(); strictLastGood.set(principalKey, store); }
      if (store) for (const [id, w] of writes) { const prev = store.get(id); if (!prev || prev.seq < w.seq) store.set(id, w); }
      sweepStrictGrace(t);
    }
    // The rows each source produced on THIS read. A source that failed (its rows, if any, are the grace copy) is
    // never a basis for hiding: unknown keeps every row as today (§1).
    // Only rows this very call built count (`built`): a source now off or failed keeps older rows in `known`.
    const freshRows: Array<{ row: Rec; source: string; index: number }> = [];
    for (const s of all) {
      const id = s.id as string; const k = known[id];
      if (k && Array.isArray(k.rows) && surfaced.built.includes(id)) (k.rows as Rec[]).forEach((r, index) => freshRows.push({ row: r, source: id, index }));
    }
    const providerFailed = new Set<string>();
    // This call's own reads, for the sources it built rows from (never a grace copy).
    const builtResults: Record<string, Readonly<Record<string, Rec>>> = {};
    for (const id of surfaced.built) { const k = known[id]; if (k && k.results && typeof k.results === 'object') builtResults[id] = k.results as Record<string, Rec>; }
    if (mode === 'filtered') {
      // The schema 1 noise filter (§1): the provider runs on each source row BEFORE rows are linked and combined, so a
      // merged row is made only of rows that are not hidden and never keeps a hidden row's words or link. A row merged
      // with a kept row therefore stays. Attention and promise rows are never hidden.
      const hidden = new Set<string>();
      for (const { row, source, index } of freshRows) {
        let result: OwnerNeedsSourceResult = { legacy: true };
        // A provider that cannot answer keeps the row as today and names its source as not checked.
        try { result = await classify(toItem(row, source), row, source, undefined, freshRows, builtResults); } catch { providerFailed.add(source); }
        if (result === undefined) hidden.add(`${source}#${index}`);
      }
      // A failed source's grace copy is never classified, but the floor still applies: a row its own source flagged as
      // agent work does not come back to the owner while that source is failing.
      for (const s of all) {
        const id = s.id as string; const k = known[id];
        if (surfaced.built.includes(id) || !AGENT_WORK_FLAG_SOURCES.has(id) || !k || !Array.isArray(k.rows)) continue;
        (k.rows as Rec[]).forEach((r, index) => { if (flaggedAgentWork(id, r)) hidden.add(`${id}#${index}`); });
      }
      if (hidden.size) surfaced = N.surfacedNeeds(known, t, NEEDS_GRACE_MS, { raw: false, exclude: hidden }) as typeof surfaced;
    }
    const attention = await get(homeReads[0]);
    const commitments = await get(homeReads[1]);
    const pool = await get(homeReads[2]);
    const names = pool.ok ? H.machineNames(pool) : {};
    const pd = pool.ok ? (pool.data as Rec) : null;
    const peers = pd && Array.isArray(pd.machines) ? (pd.machines as Rec[]).filter((m) => m && !m.isSelf && m.machineId !== pd.selfMachineId).length : null;
    const queue = H.buildNeeds(attention, t, names);
    const promised = H.buildPromised(commitments, t, peers);
    const combined = (strict ? {} : H.combineNeeds(queue, promised, surfaced)) as Rec;

    // Which source each surfaced row came from: the rows each source produced on this read.
    const rowSource = new Map<string, string>();
    for (const s of all) { const k = known[s.id as string]; if (k && Array.isArray(k.rows)) for (const r of k.rows as Rec[]) rowSource.set(String(r.key), s.id as string); }
    const combinedRows = Array.isArray(combined.all) ? (combined.all as Rec[]) : [];
    const queueKeys = new Set(((queue && (queue.all as Rec[])) || []).map((r: Rec) => String(r.key)));
    const legacyRows = combinedRows.filter((r) => r.tone !== 'unknown').map((row) => ({
      row,
      source: rowSource.get(String(row.key)) ?? (queueKeys.has(String(row.key)) ? 'attention' : 'promises'),
    }));

    const sources: NeedsAnswer['sources'] = [
      { id: 'attention', label: NEED_SOURCE_LABELS.attention, state: attention.ok && Number.isFinite(queue.count) ? 'ok' : 'failed' },
      { id: 'promises', label: NEED_SOURCE_LABELS.promises, state: commitments.ok ? (Number.isFinite(promised.count) ? 'ok' : (/switched off/i.test(String(promised.reason || promised.line || '')) ? 'off' : 'failed')) : (/switched off/.test(String(commitments.reason)) ? 'off' : 'failed') },
    ];
    for (const s of all) {
      const id = s.id as string;
      const k = known[id];
      if (!k) continue;
      const reads = Object.values(k.results as Rec);
      const state = surfaced.failed.includes(id) ? 'failed' : reads.every((r) => !(r as Rec).ok && /switched off/.test(String((r as Rec).reason))) ? 'off' : 'ok';
      sources.push({ id, label: NEED_SOURCE_LABELS[id] || id, state });
    }
    // Pending owner-approved actions (schema 2 only): typed legacy rows, so the phone's Face ID card survives (appendix).
    const approvalRows: Array<{ row: Rec; source: string }> = [];
    if (strict && deps.pendingActionApprovals) {
      let pending: ReturnType<NonNullable<NeedsDeps['pendingActionApprovals']>> | undefined;
      try { pending = deps.pendingActionApprovals(); } catch { pending = undefined; } // @silent-fallback-ok — named as could-not-check below
      sources.push({ id: 'action-approvals', label: STRICT_SOURCE_LABELS['action-approvals'], state: pending === undefined ? 'failed' : pending === null ? 'off' : 'ok' });
      for (const p of pending ?? []) {
        approvalRows.push({ source: 'action-approvals', row: { key: `approval:${p.purpose}:${p.actionKey}`, main: p.title, sub: p.why, tone: 'attn', action: { kind: 'action-approval', purpose: p.purpose, actionKey: p.actionKey } } });
      }
    }
    // A pooled read that some machine did not answer is incomplete even when it found nothing (the missing
    // machine may hold the need), so each one is named as could-not-check.
    const missingMachines = (res: Rec): string[] => {
      const d = res && res.ok ? (res.data as Rec) : null;
      const f = d && d.pool && typeof d.pool === 'object' ? (d.pool as Rec).failed : null;
      if (!Array.isArray(f)) return [];
      const self = deps.machineId();
      return f
        // A store that was never set up (no accounts added yet) is a complete "nothing", not a missing machine.
        .filter((m) => !(m && typeof m === 'object' && (m as Rec).error === 'peer-pool-unconfigured'))
        // This machine's own failed read is named as this machine; the console's label rule names the others.
        .map((m) => { const r = typeof m === 'string' ? { machineId: m } : (m as Rec); return r && r.machineId && (r.machineId === self || r.machineId === 'self') ? 'this machine' : clean(H.machineLabel(r, names), 60); });
    };
    const gaps: Array<[string, string[]]> = [['attention', missingMachines(attention)], ['accounts', known.accounts ? missingMachines(((known.accounts.results as Rec) || {}).pool as Rec) : []]];
    for (const [id, machines] of gaps) {
      if (!machines.length) continue;
      const label = `${NEED_SOURCE_LABELS[id]} on ${machines.join(', ')}`;
      const i = sources.findIndex((x) => x.id === id);
      if (i >= 0 && sources[i].state === 'ok') sources[i] = { ...sources[i], state: 'failed', label };
    }
    if (promised?.coverage === 'partial view' && (strict || combined.coverage === 'partial view')) {
      const i = sources.findIndex((x) => x.id === 'promises');
      if (i >= 0 && sources[i].state === 'ok') sources[i] = { ...sources[i], state: 'failed', label: 'promises on other machines' };
    }
    const notes = (strict ? [] : [combined.statusNote, queue && queue.statusNote]).filter((x): x is string => typeof x === 'string' && x.length > 0).map((x) => clean(x, 300));
    const rows = strict ? [
      ...((queue.all as Rec[] | undefined) ?? []).filter(row => !row.stale && row.tone !== 'unknown').map(row => ({ row, source: 'attention' })),
      // A failed source's rows here are its grace copy (surfacedNeeds adds them only inside NEEDS_GRACE_MS).
      ...surfaced.rows.filter(row => row.tone !== 'unknown').map(row => (surfaced.failed.includes(String(row.source))
        ? { row, source: String(row.source), grace: true as const } : { row, source: String(row.source) })),
      ...((promised.all as Rec[] | undefined) ?? []).filter(row => row.tone === 'attn').map(row => ({ row, source: 'promises' })),
      ...approvalRows,
    ] : legacyRows;
    return finish(rows, sources, [...new Set(notes)], mode, request, providerFailed, builtResults);
  };

  const team = async (board: NeedsSelfRead | null) => {
    const sources: NeedsAnswer['sources'] = [];
    let rows: Array<{ row: Rec; source: string }> = [];
    if (board === null) sources.push({ id: 'workBoard', label: NEED_SOURCE_LABELS.workBoard, state: 'not-for-viewer' });
    else {
      const { workBoardNeedRows } = await import(pathToFileURL(path.join(dir, 'work-model.js')).href);
      const wb = consoleResult(board);
      const raw = workBoardNeedRows(wb) as Rec[] | null;
      const off = !wb.ok && /switched off/.test(String(wb.reason));
      sources.push({ id: 'workBoard', label: NEED_SOURCE_LABELS.workBoard, state: raw === null ? 'failed' : off ? 'off' : 'ok' });
      rows = (raw || []).map((r) => ({ row: { ...r, action: { kind: 'href', href: r.href } }, source: 'workBoard' }));
    }
    for (const id of Object.keys(NEED_SOURCE_LABELS)) if (id !== 'workBoard') sources.push({ id, label: NEED_SOURCE_LABELS[id], state: 'not-for-viewer' });
    return finish(rows, sources, []);
  };

  return { owner, team };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Who is asking: the owner (bearer / owner phone), a team person (member / guest), a user on a shared machine, or nobody we know. */
export function needsViewer(req: Request, bearerOk: (req: Request) => boolean): NeedsViewerRole | null {
  if (ownerOrBearer(req, bearerOk)) return 'owner';
  const person = devicePersonOf(req);
  if (!person) return null;
  if (person.role === 'team') return person.tier === 'guest' ? 'guest' : person.tier === 'member' ? 'member' : 'team';
  // Any other resolved person is not the owner (ownerOrBearer already admitted the owner's phone): a user on a shared machine.
  return 'msp';
}

// ── The canary (spec §7 stage 1, rule 43) ──────────────────────────────────────
/** How often the synthetic need travels the real read, and how many misses in a row raise the one notice. */
export const NEEDS_CANARY_INTERVAL_MS = 60 * 60_000;
export const NEEDS_CANARY_FIRST_DELAY_MS = 2 * 60_000;
export const NEEDS_CANARY_MISSES_TO_NOTICE = 2;
/** The canary's own read waits for a whole build: two rounds of source reads, each read up to NEEDS_READ_TIMEOUT_MS. */
export const NEEDS_CANARY_READ_TIMEOUT_MS = 3 * NEEDS_READ_TIMEOUT_MS + 10_000;

export interface NeedsCanaryStatus { lastRunAt: string | null; lastOkAt: string | null; consecutiveMisses: number; lastMiss: string | null; noticeRaised: boolean }

/**
 * A recurring synthetic need that travels the real Needs-you read (the route, its auth, every source
 * read and the console models) and must come back in the answer. A miss twice in a row raises ONE
 * notice through the degradation path (the alerts topic); it clears itself on the next good round trip.
 * The synthetic item exists only for the one request that carries its single-use nonce, so no person
 * ever sees it. Signal only: it never hides, holds or changes the list.
 */
export class NeedsCanary {
  private nonce: string | null = null;
  private st: NeedsCanaryStatus = { lastRunAt: null, lastOkAt: null, consecutiveMisses: 0, lastMiss: null, noticeRaised: false };
  constructor(private readonly deps: { read: (path: string) => Promise<NeedsSelfRead>; now?: () => number; notice: (why: string) => void; cleared?: () => void }) {}

  /** The synthetic row for a request carrying the current nonce, else null. Consumes the nonce. */
  synthetic(nonce: unknown): NeedItem | null {
    if (typeof nonce !== 'string' || !this.nonce || nonce !== this.nonce) return null;
    this.nonce = null;
    return { id: `canary:${nonce}`, title: 'Needs-you canary', why: 'A synthetic check that the list works.', detail: null, tone: 'attn', source: 'canary', sourceLabel: 'the canary', action: { kind: 'href', href: '#/agent' }, refs: [] };
  }

  status(): NeedsCanaryStatus { return { ...this.st }; }

  async tick(): Promise<boolean> {
    const at = new Date(this.deps.now ? this.deps.now() : Date.now()).toISOString();
    this.st.lastRunAt = at;
    const nonce = `c${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    this.nonce = nonce;
    let why: string | null = null;
    try {
      const r = await this.deps.read(`/needs?canary=${nonce}`);
      const b = (r.body && typeof r.body === 'object' ? r.body : {}) as { items?: Array<{ id?: unknown }>; count?: unknown };
      if (r.status !== 200) why = `the read answered ${r.status || 'nothing'}`;
      else if (!Array.isArray(b.items) || !b.items.some((i) => i && i.id === `canary:${nonce}`)) why = 'the synthetic need did not come back in the list';
      else if (typeof b.count !== 'number' || b.count < 1) why = 'the synthetic need was not counted';
    } catch (err) {
      // @silent-fallback-ok — not silent: the failed read is the miss being counted, and two in a row raise the notice
      why = `the read failed: ${err instanceof Error ? err.message : String(err)}`;
    }
    this.nonce = null;
    if (!why) {
      this.st.lastOkAt = at;
      this.st.consecutiveMisses = 0;
      if (this.st.noticeRaised) { this.st.noticeRaised = false; this.deps.cleared?.(); }
      return true;
    }
    this.st.consecutiveMisses += 1;
    this.st.lastMiss = why;
    if (this.st.consecutiveMisses >= NEEDS_CANARY_MISSES_TO_NOTICE && !this.st.noticeRaised) {
      this.st.noticeRaised = true;
      this.deps.notice(why);
    }
    return false;
  }
}

/**
 * Whether a non-owner phone may read the work board at all: the board's own device rule decides, so this
 * read never shows a team person more than their phone could already ask for (spec §4.4).
 */
export function teamMayReadBoard(req: Request): boolean {
  const rule = DEVICE_ALLOWLIST.find((r) => r.method === 'GET' && r.re.test('/mobile/work-board'));
  const person = devicePersonOf(req);
  if (!rule || !person || rule.ownerOnly) return false;
  if (person.role !== 'team') return true;
  return !!person.tier && tierAtLeast(person.tier, rule.tier ?? 'owner');
}

export function mountNeedsRoutes(router: Router, deps: NeedsDeps & { canary?: NeedsCanary }): void {
  const composer = createFullComposer(deps);
  const now = () => (deps.now ? deps.now() : Date.now());
  const signingKey = randomBytes(32);
  const snapshot = (answer: Composed) => {
    const hash = createHash('sha256');
    // Schema 1 keeps its digest (id and action), so its paging is unchanged. Schema 2's covers what a row asks and how
    // it is presented, so a page cannot silently change under a cursor (§1).
    for (const item of answer.items) {
      if (answer.schemaVersion !== 2) { hash.update(JSON.stringify([item.id, item.action])); continue; }
      const options = item.action && typeof item.action === 'object' && 'options' in item.action ? item.action.options : null;
      hash.update(JSON.stringify([item.id, item.action, item.legacy === true, item.title, options]));
    }
    return { answer, digest: hash.digest('base64url') };
  };
  type Snapshot = ReturnType<typeof snapshot>;
  // Keep only the first page and its digest after a build. Concurrent fresh reads share the build.
  let inFlight: Promise<Snapshot> | null = null;
  let last: { at: number; first: Snapshot } | null = null;
  const ownerFresh = () => {
    if (!inFlight) {
      // Schema 1 (gate off, or the gate's noise filter) is the same for every owner: whether a row is hidden
      // never depends on who asks, so this shared answer and its cache serve every schema 1 owner read.
      // SEAM (Design Standards ruling 2026-11-30): this shared cache may hold only hidden verdicts that do not depend
      // on the principal. The provider is called here with no request, so it cannot read one. Any hidden check that
      // reads the device principal (who is asking, which device, which person) must bypass this cache and compose
      // per request, as the in-place-v2 path does; otherwise one reader's verdict would be served to another.
      // E2E-PAIRING: EXEMPT — comment only at this seam; the cache behaviour is proven in tests/unit/needs-owner-source-adapters.test.ts.
      inFlight = composer.owner(undefined, 'v1').then(snapshot).then((full) => {
        last = { at: now(), first: { ...full, answer: page(full.answer, 0) } };
        return full;
      }).finally(() => { inFlight = null; });
    }
    return inFlight;
  };
  const handle = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const role = needsViewer(req, deps.bearerOk);
    if (!role) { res.status(403).json({ error: 'needs-viewer-unknown', detail: 'This phone is not linked to a person on this agent.' }); return; }
    // needs-you-owner-source-adapters §1: only an `in-place-v2` owner client receives schema 2, and only with the
    // gate on. Every other client gets schema 1 (the gate's noise filter when it is on); 426 is retired.
    const contract: NeedsContract = req.get('X-Instar-Needs-Contract') === NEEDS_CONTRACT_V2 ? 'v2' : 'v1';
    const strict = role === 'owner' && !!deps.ownerCardCandidate && contract === 'v2';
    try {
      const cursor = req.query.cursor;
      // Four bytes of page position plus a 32-byte signature, encoded without padding.
      const cursorBytes = typeof cursor === 'string' && /^[A-Za-z0-9_-]{48}$/.test(cursor) ? Buffer.from(cursor, 'base64url') : null;
      const start = cursorBytes?.readUInt32BE(0) ?? 0;
      if (cursor !== undefined && (!cursorBytes || start % NEEDS_MAX_ITEMS !== 0)) {
        res.status(400).json({ error: 'needs-cursor-invalid' }); return;
      }
      const canaryRow = cursor === undefined && role === 'owner' && deps.canary && !deps.ownerCardCandidate ? deps.canary.synthetic(req.query.canary) : null;
      const full = role === 'owner'
        ? strict
          ? snapshot(await composer.owner(req, 'v2'))
          : (!cursorBytes && !canaryRow && last && now() - last.at < NEEDS_CACHE_MS ? last.first : await ownerFresh())
        : snapshot(await composer.team(teamMayReadBoard(req) ? deps.boardFor(req) : null));
      const device = deviceAdmissionIdentity(req);
      // A cursor is bound to its reader and its contract: a schema 1 cursor never pages a schema 2 list.
      const principal = [role, device?.keyHash ?? null, devicePersonOf(req)?.userId ?? null, ...(strict ? ['in-place-v2'] : [])];
      const token = (offset: number) => {
        const position = Buffer.alloc(4);
        position.writeUInt32BE(offset);
        const signature = createHmac('sha256', signingKey).update(JSON.stringify([principal, full.digest, offset])).digest();
        return Buffer.concat([position, signature]);
      };
      if (cursorBytes && (full.answer.count <= NEEDS_MAX_ITEMS || start >= full.answer.count || !timingSafeEqual(cursorBytes, token(start)))) {
        res.status(409).json({ error: 'needs-cursor-stale' }); return;
      }
      const answer = page(full.answer, start);
      if (canaryRow) {
        answer.items = [...answer.items.slice(0, NEEDS_MAX_ITEMS - 1), canaryRow];
        answer.count += 1;
        answer.truncated = answer.count > answer.items.length;
      } else if (answer.count > NEEDS_MAX_ITEMS) {
        answer.continuation = {
          start, previousCursor: start ? token(start - NEEDS_MAX_ITEMS).toString('base64url') : null,
          nextCursor: start + NEEDS_MAX_ITEMS < answer.count ? token(start + NEEDS_MAX_ITEMS).toString('base64url') : null,
        };
      }
      const caller = principalOf(req);
      const appBuild = role === 'owner' && caller.kind === 'device' ? deps.appBuildFor?.(caller.deviceId) : undefined;
      // Ladder evidence (needsYou.ownerAdmission, `negotiated-owner-read`): one row per in-place-v2 owner page that
      // the gate actually delivered as a schema 2 body: a GET answered 200 whose response finished. A HEAD (Express
      // routes it here and strips the body), a conditional GET answered 304, or a reader that went away before the
      // body was sent delivered no list, so none is a sample. Best effort: a failed append drops the sample, never
      // the answer. owner-ask-preservation and owner-ask-lost will be recorded by the replay route (piece 4).
      // E2E-PAIRING: EXEMPT — no route added; one evidence row on an existing read, proven through the mounted handler in
      // tests/unit/needs-owner-source-adapters.test.ts; GET /needs stays covered by tests/e2e/needs-read-alive.test.ts.
      if (strict && req.method === 'GET') {
        const context = { principal: caller.kind, schemaVersion: 2, start, count: answer.count, divertedCount: answer.divertedCount ?? 0, complete: answer.complete };
        res.once('finish', () => {
          if (res.statusCode === 200) featureEvidence.record('needsYou.ownerAdmission', { kind: 'fired', reason: 'negotiated-owner-read', context });
        });
      }
      res.json({ ...answer, viewer: { role, ...(appBuild ? { appBuild } : {}) } } satisfies NeedsAnswer);
    } catch (err) {
      // The list could not be built at all: say so; a surface shows "could not check" and keeps the strip.
      res.status(500).json({ error: 'needs-read-failed', detail: clean(operatorError(err), 200) });
    }
  };
  router.post('/needs/withdrawals', async (req, res) => {
    if (!deps.withdrawalJournalFor) { res.status(503).json({ error: 'needs-withdrawal-unavailable' }); return; }
    try {
      const journal = await deps.withdrawalJournalFor(req);
      if (!journal) { res.status(403).json({ error: 'needs-coordinator-required' }); return; }
      const result = await withdrawOwnerNeedsAsk(journal, req.body);
      switch (result.status) {
        case 'withdrawn':
          res.json({ status: result.status });
          return;
        case 'invalid':
          res.status(400).json({ error: 'needs-invalid-ask-identity' });
          return;
        case 'forbidden':
          res.status(403).json({ error: 'needs-coordinator-required' });
          return;
        case 'stale':
          res.status(409).json({ error: 'needs-ask-changed' });
          return;
        case 'unavailable':
          res.status(503).json({ error: 'needs-withdrawal-unavailable' });
          return;
      }
    } catch {
      // @silent-fallback-ok: no success is reported if source authority or durability is unavailable.
      res.status(503).json({ error: 'needs-withdrawal-unavailable' });
    }
  });

  router.get('/needs/canary', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.bearerOk(req)) { res.status(403).json({ error: 'bearer-required' }); return; }
    if (!deps.canary) { res.status(503).json({ error: 'needs-canary-off' }); return; }
    res.json(deps.canary.status());
  });
  router.get('/needs', handle);
  router.get('/mobile/needs', handle);
}
