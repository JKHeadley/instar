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
import { waitEpisodeId } from '../core/ChiefOfStaffWaitCards.js';
import { needRef } from '../core/AgentLinks.js';
import { atomicWriteFileSync } from '../core/hostSemaphoreCore.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Request, Response, Router } from 'express';
import { ownerOrBearer } from './mobileCapacityRoutes.js';
import { deviceAdmissionIdentity, devicePersonOf, ownerDeviceOnly, principalOf, DEVICE_ALLOWLIST } from './mobilePairingRoutes.js';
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
  'test-line': 'machines whose automatic test-line repair stopped',
  'waiting-machines': 'machines waiting for your answer',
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
  'test-line': { posture: 'lease-holder', why: 'the stopped-repair breaker lives on the lease holder\'s skew rows; read with scope=pool so any machine finds the holder\'s file, and an unread holder is can\'t tell, never nothing.' },
  health: { posture: 'machine-local', why: 'by design: the health of the machine answering (mobile-health-issues.md); the phone asks every machine it can reach.' },
  'waiting-machines': { posture: 'machine-local', why: 'by design: a hold rests on what the answering machine itself knows of a pairing, and Keep or Remove there says nothing for another machine.' },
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
  /** Opaque reference to this source request, independent of display grouping. */
  linkRef?: string;
  waitEpisode?: string;
  reminder?: { ref: string; changedMs: number; until: number | null };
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
  /**
   * A pull request waiting for the owner's approval on GitHub (docs/specs/github-approval-from-the-app.md).
   * Additive and optional: `githubUrl` opens its changes, `headSha` is the version the owner would approve, and
   * `approveAvailable` says whether this machine can record the approval on the owner's Face ID tap
   * (POST /mobile/github/approvals/:pr/approve). A reader that does not know them shows the row as before.
   */
  pr?: number;
  githubUrl?: string;
  prTitle?: string;
  prSummary?: string;
  headSha?: string;
  approveAvailable?: boolean;
}

export interface NeedsAnswer {
  inbox?: { later: number; active: number; showingLater: boolean; available: boolean };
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

export type NeedsReadOrigin = 'needs' | 'mobile-needs';

export interface NeedsDeps {
  placementRead?: () => Pick<import('../core/accountPlacementExclusions.js').PlacementGateState, 'state' | 'handsOff'>;
  workHistory?: () => Pick<import('../core/WorkBoardService.js').WorkBoardService, 'cardIds' | 'view'> | null;
  settledDocument?: (ref: string) => boolean;
  inboxOwner?: (req: Request) => boolean;
  inboxMarkers?: import('../core/ConversationReadMarkers.js').ConversationReadMarkerStore | null;
  /** GET one of this server's own routes with its own token. */
  read: (path: string, origin?: NeedsReadOrigin) => Promise<NeedsSelfRead>;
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
  /**
   * The gated provider for the read-only replay (§9), built whatever the flag says. Absent = no replay route here.
   * It is only ever called with no request, so no device-bound admission can be made or minted through it.
   */
  replayCandidate?: NeedsDeps['ownerCardCandidate'];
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

/**
 * The packaged console: `<package>/dashboard/console`, two folders above this file in both layouts
 * (src/server in a checkout, dist/server in the built package: rootDir src, outDir dist).
 */
const PACKAGED_CONSOLE_DIR = fileURLToPath(new URL('../../dashboard/console', import.meta.url));

/**
 * The console models load through PLAIN STRING import() targets. The verifier's import scan
 * (src/localVerify/runtimeImportGraph.ts) follows only literal targets and, by design, refuses any
 * computed one; a computed target here made every test that builds the server lose its isolated
 * re-run. A `consoleDir` that is not the packaged console is therefore refused with a plain reason
 * (the read fails, as a failed load did before) rather than silently loaded from elsewhere. The
 * comparison is lexical (path.resolve, no symlink resolution): the same folder named through a
 * symlink or another alias is refused too.
 */
function packagedConsole(dir: string): void {
  if (path.resolve(dir) !== PACKAGED_CONSOLE_DIR) {
    // A fixed reason: the Needs handlers return operatorError(err) to the caller, so no path goes into it.
    throw new Error('Console models load only from the packaged console.');
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface ConsoleModels { needs: any; home: any }
let modelLoad: Promise<ConsoleModels> | null = null;
function loadModels(dir: string): Promise<ConsoleModels> {
  try { packagedConsole(dir); } catch (e) { return Promise.reject(e); }
  let p = modelLoad;
  if (!p) {
    p = Promise.all([
      // @ts-expect-error TS7016: the console models are plain JS outside rootDir, typed any by design.
      import('../../dashboard/console/needs-model.js'),
      // @ts-expect-error TS7016: as above.
      import('../../dashboard/console/home-model.js'),
    ]).then(([needs, home]) => ({ needs, home }));
    p.catch(() => { if (modelLoad === p) modelLoad = null; }); // @silent-fallback-ok — a failed load is retried next read; the caller still gets the rejection
    modelLoad = p;
  }
  return p;
}

/** The console's read result shape (console.js getOnce), from a self-read. */
export function consoleResult(r: NeedsSelfRead): Rec {
  // A 503 that says the feature is still starting (or not ready) is not "off": the list must not read it as nothing waiting.
  if (r.status === 503) {
    if ((r.body as Rec | null)?.reason === 'chief-of-staff-read-unavailable') {
      return { ok: false, reason: 'the Chief of Staff status could not be read' };
    }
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

type Lookup = { ref: string; ours?: boolean; held?: boolean; elsewhere?: boolean; incomplete?: boolean; representative?: string };
const presentKey = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
function attentionRef(entry: Rec): string | undefined {
  const key = presentKey(entry.conditionKey) ? entry.conditionKey : entry.id;
  return presentKey(key) ? needRef('attention:' + key) : undefined;
}

function cardRef(card: Rec): string | undefined {
  if (!presentKey(card.id) || !presentKey(card.status)) return;
  const key = 'work:' + card.id;
  if (card.status === 'needs-approval') return presentKey(card.materialHash) && /^[a-f0-9]{64}$/.test(card.materialHash)
    ? needRef(key + ':approve:' + card.materialHash) : undefined;
  if (card.question != null) {
    const q = (card.question as Rec).id;
    return presentKey(q) ? needRef(key + ':question:' + q) : undefined;
  }
  if (card.waitEpisode != null) return presentKey(card.waitEpisode) && /^[a-f0-9]{16}$/.test(card.waitEpisode)
    ? needRef(key + ':wait:' + card.waitEpisode) : undefined;
  return needRef(key);
}

// Keep identity tied to the exact snapshot that supplied the words and action, even on a grace read.
function waitingCards(data: Rec | undefined): Map<string, Rec> {
  const lane = Array.isArray(data?.lanes) && data.lanes.find(l => l?.lane === 'waiting-on-you');
  const cards: Rec[] = Array.isArray(lane?.cards) ? lane.cards.filter((c: Rec) => c?.id) : [];
  return new Map(cards.map(c => [String(c.id), c]));
}

function rowRef(row: Rec, source: string): string | undefined {
  if (source === 'attention' || source === 'workBoard' || source === 'document-decisions')
    return presentKey(row.linkRef) && /^[a-f0-9]{32}$/.test(row.linkRef) ? row.linkRef : undefined;
  if (source === 'chief-of-staff' && typeof row.key === 'string' && row.key.endsWith(':')) return;
  if (source === 'promises' && !presentKey((row.action as Rec)?.id)) return;
  if (!presentKey(row.key) || row.positional || source === 'secrets' || source === 'feedback') return;
  return needRef(row.key);
}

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
  const linkRef = rowRef(row, source);
  const sub = clean(row.sub, DETAIL_MAX);
  const detail = clean(row.detail, DETAIL_MAX);
  return {
    ...(linkRef ? { linkRef } : {}),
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
    ...(source === 'chief-of-staff' && typeof row.waitEpisode === 'string' && /^[0-9a-f]{16}$/.test(row.waitEpisode)
      ? { waitEpisode: row.waitEpisode } : {}),
    ...cardOf(row.card),
    ...alsoOpensOf(row.alsoOpens),
    ...githubOf(row),
  };
}

const GITHUB_URL = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[1-9][0-9]{0,9}\/files$/;

/** The pull-request fields of a code-owner approval row, each validated; anything malformed is left out. */
export function githubOf(row: Rec): Pick<NeedItem, 'pr' | 'githubUrl' | 'prTitle' | 'prSummary' | 'headSha' | 'approveAvailable'> {
  const out: Pick<NeedItem, 'pr' | 'githubUrl' | 'prTitle' | 'prSummary' | 'headSha' | 'approveAvailable'> = {};
  if (!(typeof row.pr === 'number' && Number.isInteger(row.pr) && row.pr > 0)) return out;
  out.pr = row.pr;
  if (typeof row.githubUrl === 'string' && GITHUB_URL.test(row.githubUrl) && row.githubUrl.includes(`/pull/${row.pr}/`)) out.githubUrl = row.githubUrl;
  const title = clean(row.prTitle, 256);
  if (title) out.prTitle = title;
  const summary = clean(row.prSummary, DETAIL_MAX);
  if (summary) out.prSummary = summary;
  if (typeof row.headSha === 'string' && /^[0-9a-f]{40}$/.test(row.headSha)) out.headSha = row.headSha;
  if (typeof row.approveAvailable === 'boolean') out.approveAvailable = row.approveAvailable && out.headSha !== undefined;
  return out;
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
  owner: (request?: Request, contract?: NeedsContract, origin?: NeedsReadOrigin) => Promise<Omit<NeedsAnswer, 'viewer'>>;
  /** A team person's list: their work board only. */
  team: (board: NeedsSelfRead | null) => Promise<Omit<NeedsAnswer, 'viewer'>>;
}

type Composed = Omit<NeedsAnswer, 'viewer'>;
type ComposerDeps = Pick<NeedsDeps, 'placementRead' | 'read' | 'consoleDir' | 'agentName' | 'machineId' | 'now' | 'ownerCardCandidate' | 'pendingActionApprovals'> & {
  repairs?: RepairMemory;
  /** The replay's observer (§9): every verdict the gate reaches, with the row it read. Never set on the live composer. */
  onVerdict?: (v: { mode: 'filtered' | 'strict'; source: string; id: string; row: Rec; floor: boolean; result: OwnerNeedsSourceResult | 'provider-failed' }) => void;
  /** The replay's observer for schema 2 rows that leave the list after their verdict (diverted, held, or covered by their card). */
  onPlacement?: (v: { source: string; id: string; placement: 'diverted' | 'held' | 'covered' | 'merged'; reason: string }) => void;
};
/** legacy: the gate is off. filtered: schema 1 with proven non-asks removed. strict: schema 2. */
type ComposeMode = 'legacy' | 'filtered' | 'strict';

/** Sources only schema 2 carries; their labels stay out of NEED_SOURCE_LABELS so schema 1 and team answers are unchanged. */
const STRICT_SOURCE_LABELS: Record<string, string> = { 'action-approvals': 'actions waiting for your approval' };
/** Sources whose own row flag `ownerAction: false` already proves agent work (the composer floor, before any provider). */
// accounts: a pool repair episode describes operations, not an authenticated request to this owner (#3887); the console
// marks a sign-in row `ownerAction: false` only for a machine that repairs sign-ins by itself.
const AGENT_WORK_FLAG_SOURCES = new Set(['workBoard', 'repos', 'context', 'health', 'accounts']);
/** The floor alone, for a grace copy: the row's own stored flag is a known negative, so it needs no fresh read. */
// A card the board marks with-person is never agent work, whatever else the row says (needs-you-with-person-never-hidden).
const flaggedAgentWork = (source: string, row: Rec): boolean => AGENT_WORK_FLAG_SOURCES.has(source) && row.ownerAction === false && !isWithPersonBoardRow(row);
// Automatic repair evidence stores machine ids or account-and-machine condition keys
// with confirmation times. Hands-off entries never enter this map. Replay gets a private snapshot.
type RepairMemory = { started: number; applied: number; removed: number; automatic: Map<string, number>; file?: string; dirty?: boolean };
const repairMemory = (): RepairMemory => ({ started: 0, applied: 0, removed: 0, automatic: new Map() });
const REPAIR_GRACE_MS = 30 * 60_000;

// Express supplies the agent directory on the first owner request. Replays and
// standalone composers keep their private, memory-only maps.
function restoreRepairs(memory: RepairMemory, stateDir: string, now: number): void {
  if (memory.file || !stateDir) return;
  memory.file = path.join(stateDir, 'state', 'needs-automatic-repairs.json');
  try {
    const saved = JSON.parse(fs.readFileSync(memory.file, 'utf8'));
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
    for (const [id, at] of Object.entries(saved)) {
      if (id.trim() && typeof at === 'number' && Number.isSafeInteger(at) && at <= now && now - at <= REPAIR_GRACE_MS) {
        memory.automatic.set(id, at);
      } else memory.dirty = true;
    }
  } catch { /* @silent-fallback-ok: missing or unreadable evidence cannot hide a sign-in. */ }
}

const REPAIR_TARGET = /^subscription-relogin:([^:]+):(.+)$/;
/** What each folded notice stands for: the account it names on its own machine, else the machine. A name that does not fit is unknown. */
const repairOrigins = (items: Rec[]): unknown[] => items.flatMap(i =>
  [i.machineId, ...(Array.isArray(i.coalescedFrom) ? i.coalescedFrom : [])].map(id => {
    const target = REPAIR_TARGET.exec(String(i.conditionKey ?? ''));
    return !target ? id : target[2] === id ? i.conditionKey : null;
  }));

function currentHandsOff(deps: ComposerDeps): ReadonlySet<string> {
  const read = deps.ownerCardCandidate && deps.placementRead?.();
  // An unreadable file can still carry the last good set for automatic repair.
  return read?.state === 'ok' && read.handsOff ? read.handsOff : new Set<string>();
}

function repairAnswers(memory: RepairMemory, seq: number, startedAt: number, now: number,
  notices: Rec[], accounts: Rec[], reads: Record<string, Rec>, self: string | null) {
  const pool = reads.pool?.ok ? reads.pool.data as Rec : null;
  const repair = reads.relogin?.ok ? reads.relogin.data as Rec : null;
  const coverage = repair?.pool as Rec | undefined;
  const missing = new Set<string>();
  const disabled = (read: Rec) => read?.reason === 'switched off on this agent' || (read?.data as Rec)?.enabled === false;
  const off = disabled(reads.pool) || disabled(reads.relogin);
  let incomplete = !off && (!Array.isArray(pool?.accounts) || !Array.isArray(repair?.episodes) || !Array.isArray(repair?.blockers));
  // A disabled repair feature is not a failed accounts read. It still cannot confirm a repair.
  const unverified = new Set<string>();
  for (const [target, list] of [
    [missing, (pool?.pool as Rec)?.failed], [missing, coverage?.failed],
    [missing, coverage?.episodesUnknown], [missing, coverage?.blockersUnknown],
    [unverified, coverage?.unavailable], [unverified, coverage?.configsMissing],
  ] as const) {
    if (list == null) continue;
    if (!Array.isArray(list)) { incomplete = true; continue; }
    for (const entry of list) {
      if (entry?.error === 'peer-pool-unconfigured') continue;
      const id = typeof entry === 'string' ? entry : entry?.machineId;
      if (typeof id !== 'string' || !id.trim()) incomplete = true;
      else target.add(id === 'self' && self ? self : id);
    }
  }
  const named = new Set<string>();
  for (const row of notices) {
    if (!row.stale && /^subscription-relogin[|]/i.test(String(row.key)) && Array.isArray(row.repairOrigins)) {
      for (const id of row.repairOrigins) if (typeof id === 'string' && id.trim()) named.add(id);
    }
  }
  // Even without an attention row, a newer complete answer can revoke an earlier decision.
  const current = seq > memory.applied;
  const ages = new Map<string, number>();
  for (const id of new Set([...memory.automatic.keys(), ...named])) {
    const target = REPAIR_TARGET.exec(id);
    const machine = target?.[2] ?? id;
    if (incomplete) missing.add(machine);
    const rows = accounts.filter(a => (a.relogin as Rec)?.machineId === machine && (!target || (a.relogin as Rec).accountId === target[1]));
    const configs: Rec[] = Array.isArray(coverage?.configs) ? coverage.configs.filter((c: Rec) => c?.machineId === machine) : [];
    const contrary = off || configs.some(c => c.mode !== 'unattended');
    const prior = memory.automatic.get(id);
    const gap = missing.has(machine) || unverified.has(machine);
    // The named account is read as working again: its notice outlived the repair. Absent, unknown or waiting proves nothing.
    const held: Rec[] = target && Array.isArray(pool?.accounts) ? pool.accounts.filter((a: Rec) => a?.id === target[1] && a.machineId === machine) : [];
    const works = configs.length > 0 && held.length === 1 && held[0].status === 'active' && held[0].identityDrifted !== true;
    const confirmed = !gap && (works || rows.length > 0 && rows.every(a => flaggedAgentWork('accounts', a)));
    // An already named machine can confirm its own policy even if attention is temporarily unreadable.
    const at = contrary ? undefined : gap ? prior : confirmed ? startedAt : undefined;
    if (at === undefined || now < at || now - at > REPAIR_GRACE_MS) {
      if (current && memory.automatic.delete(id)) {
        memory.removed = seq;
        memory.dirty = true;
      }
      continue;
    }
    if (current && prior !== at) {
      memory.automatic.set(id, at);
      memory.dirty = true;
    }
    if (current || prior !== undefined) ages.set(id, gap ? Math.floor((now - at) / 60_000) : -1);
  }
  if (current) memory.applied = seq;
  if (current && memory.file && memory.dirty) {
    try {
      atomicWriteFileSync(memory.file, JSON.stringify(Object.fromEntries(memory.automatic)), { operation: 'needs.saveAutomaticRepairs' });
      memory.dirty = false;
    } catch { /* @silent-fallback-ok: keep the in-process decision and retry on the next owner read. */ }
  }
  return { missing, incomplete, ages };
}

/** A Work Board row whose card waits on the person to act (work-model.js `board.withPerson`). */
const isWithPersonBoardRow = (row: Rec): boolean => !!row.board && typeof row.board === 'object' && (row.board as Rec).withPerson === true;

function page(answer: Composed, start: number): Composed {
  return { ...answer, items: answer.items.slice(start, start + NEEDS_MAX_ITEMS) };
}

/**
 * One row per card (needs-you-owner-source-adapters §6), schema 2: a Chief of Staff "waiting on you" row is dropped only
 * after the Chief of Staff's own wait card was classified and survives in this same list (admitted or kept as today) AND
 * both name the same wait episode. A card that lags a new episode, a missing episode on either side, or a card that was
 * hidden leaves the Chief of Staff row as today. Not a hide: the card row carries the same ask.
 */
function suppressCoveredWaits(items: NeedItem[], shownRows: Map<NeedItem, { row: Rec; source: string; grace?: true }>, onCovered?: (item: NeedItem, lead: NeedItem) => void): void {
  const cardEpisodes = new Map<string, NeedItem>();
  for (const it of items) {
    const from = shownRows.get(it);
    if (!from || from.source !== 'workBoard') continue;
    // A grace copy was never classified on this read, so it never stands in for a current Chief of Staff row.
    if (from.grace) continue;
    const b = from.row.board && typeof from.row.board === 'object' ? from.row.board as Rec : null;
    if (!b || b.serverOwned !== true || typeof b.waitEpisode !== 'string' || !Array.isArray(b.covers)) continue;
    for (const k of b.covers) if (typeof k === 'string' && k.startsWith('cos:waiting:')) cardEpisodes.set(k + '|' + b.waitEpisode, it);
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
    const lead = cardEpisodes.get(key + '|' + from.row.waitEpisode);
    if (lead) { onCovered?.(items[i], lead); items.splice(i, 1); }
  }
}

/**
 * Schema 2's version of schema 1's collapseRepeats (home-model.js), for rows kept as today only: two rows of one source
 * with the same words, the same detail and the same link are one thing listed twice, so the first one stays and says
 * how many there are. Rows whose detail differs are two asks and are never folded: the two feedback approvals share
 * their words and link but name different models ("sorts incoming reports" / "decides which reports get fixed").
 * An admitted row, or any row whose action is not a plain link, is never folded.
 */
export function foldRepeatedLegacyRows(items: NeedItem[], onMerged?: (item: NeedItem, lead: NeedItem) => void): void {
  const words = (t: unknown) => String(t ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[.\s…]+$/, '').trim();
  const groups = new Map<string, number[]>();
  items.forEach((it, i) => {
    // Only a plain link row: an approval, attention, topic or promise row names its own request, so two of them are two asks.
    const a = it.action as { kind?: unknown; href?: unknown } | undefined;
    if (it.legacy !== true || !words(it.title) || !a || a.kind !== 'href' || typeof a.href !== 'string' || !a.href || it.askId) return;
    const k = JSON.stringify([it.source, words(it.title), words(it.why), a.href]);
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const drop = new Set<number>();
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    const lead = items[idx[0]];
    const n = idx.length;
    const leadWhy = typeof lead.why === 'string' ? lead.why : '';
    const counted = String(lead.title ?? '').trim().startsWith(`${n} `) || leadWhy.startsWith(`${n} of these`);
    items[idx[0]] = { ...lead, why: counted ? lead.why : [`${n} of these`, leadWhy].filter(Boolean).join(' · ') };
    for (const i of idx.slice(1)) { drop.add(i); onMerged?.(items[i], lead); }
  }
  for (let i = items.length - 1; i >= 0; i--) if (drop.has(i)) items.splice(i, 1);
}

/** Direct callers receive the same bounded first page as before. */
export function createNeedsComposer(deps: ComposerDeps): NeedsComposer {
  const full = createFullComposer(deps);
  return {
    owner: async (request, contract, origin) => page(await full.owner(request, contract, origin), 0),
    team: async (board) => page(await full.team(board), 0),
  };
}

function createFullComposer(deps: ComposerDeps) {
  const repairs = deps.repairs ?? repairMemory();
  const now = () => (deps.now ? deps.now() : Date.now());
  const dir = deps.consoleDir ?? resolveConsoleDir();
  // Kept across reads so a failed source keeps its last good rows for the grace period (needs-model.js).
  const legacyKnown: Record<string, Rec> = {};
  let legacyApplied = 0;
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
  const classify = async (mode: 'filtered' | 'strict', it: NeedItem, row: Rec, source: string, request: Request | undefined, rows: ReadonlyArray<{ row: Rec; source: string }>, results?: OwnerNeedsSourceContext['results']): Promise<OwnerNeedsSourceResult> => {
    const seen = (result: OwnerNeedsSourceResult | 'provider-failed', floor = false) => deps.onVerdict?.({ mode, source, id: it.id, row, floor, result });
    if (flaggedAgentWork(source, row)) { seen(undefined, true); return undefined; }
    let result: OwnerNeedsSourceResult;
    try { result = await deps.ownerCardCandidate!(it, request, { row, rows, ...(results ? { results } : {}) }); } catch (err) { seen('provider-failed'); throw err; }
    seen(result);
    return result;
  };

  const finish = async (rows: Array<{ row: Rec; source: string; grace?: true }>, sources: NeedsAnswer['sources'], notes: string[], mode: ComposeMode = 'legacy', request?: Request, providerFailed = new Set<string>(), results?: OwnerNeedsSourceContext['results'], lookup?: Lookup): Promise<Composed> => {
    const seen = new Set<string>();
    const ids = new Set<string>();
    const items: NeedItem[] = [];
    const heldRows = new Set<string>();
    const divertedRows = new Set<string>();
    // Only rows the agent itself handles. A held row is diverted too, but the owner may still have to act on it.
    const agentRows = new Set<string>();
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
      if (grace) { if (flaggedAgentWork(source, row)) { divertedRows.add(rowKey); agentRows.add(rowKey); continue; } keepAsToday(it, row, grace); continue; }
      // Only a shown row claims its key: a later copy of a held or hidden row is still decided on its own.
      let result: OwnerNeedsSourceResult;
      // A provider that cannot answer leaves the row as today: unsure never hides (§1).
      try { result = await classify('strict', it, row, source, request, contextRows, results); } catch { providerFailed.add(source); keepAsToday(it, row); continue; }
      if (result === undefined) { divertedRows.add(rowKey); agentRows.add(rowKey); continue; }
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
        if (lookup && admitted.reason !== 'request-unavailable' && rowRef(row, source) === lookup.ref) lookup.held = true;
        if (admitted.reason !== 'request-unavailable' && candidate.responsibility === 'owner-required') heldRows.add(rowKey);
        deps.onPlacement?.({ source, id: it.id, placement: candidate.ownerAction ? 'held' : 'diverted', reason: `admission held: ${String(admitted.reason)}` });
        continue;
      }
      if (admitted.disposition === 'route-to-agent') { divertedRows.add(rowKey); agentRows.add(rowKey); deps.onPlacement?.({ source, id: it.id, placement: 'diverted', reason: 'admission routed it to the agent' }); continue; }
      if (admitted.disposition !== 'show') { deps.onPlacement?.({ source, id: it.id, placement: 'held', reason: `admission disposition ${String(admitted.disposition)}` }); continue; }
      const presentation = ownerNeedsPresentation(candidate.presentation, admitted.action.kind);
      if (!presentation) { heldRows.add(rowKey); if (lookup && rowRef(row, source) === lookup.ref) lookup.held = true; deps.onPlacement?.({ source, id: it.id, placement: 'held', reason: 'no reviewed presentation for this action' }); continue; }
      const wantsDetail = OWNER_NEEDS_DETAIL_PRESENTATIONS.has(presentation.key);
      // A presentation that must show the owner what they act on, without that detail, stays as today.
      if (wantsDetail && !candidate.detail) { keepAsToday(it, row); continue; }
      const { card: _card, alsoOpens: _alsoOpens, ...plain } = it;
      const { action, ownerAction } = admitted;
      if (source === 'workBoard' && action.kind === 'answer') {
        plain.linkRef = needRef('work:' + action.cardId + ':question:' + action.questionId);
      }
      if (source === 'workBoard' && action.kind === 'approval' && candidate.detail && 'materialHash' in candidate.detail) {
        const cardId = (row.board as Rec)?.cardId;
        if (presentKey(cardId)) plain.linkRef = cardRef({ id: cardId, status: 'needs-approval', materialHash: candidate.detail.materialHash });
      }
      seen.add(rowKey);
      // An instructions row names its reviewed template beside the two-key action (appendix).
      const template = action.kind === 'instructions' ? admitted.template : undefined;
      push({ ...plain, presentation: presentation.key, ...(template ? { template } : {}), title: presentation.title, why: presentation.why, detail: wantsDetail ? candidate.detail! : presentation.detail, ownerAction, action }, { row, source });
    }
    if (mode === 'strict') suppressCoveredWaits(items, shownRows, (it, lead) => {
      if (lookup && (it.linkRef === lookup.ref || it.id === lookup.representative)) lookup.representative = lead.id;
      deps.onPlacement?.({ source: it.source, id: it.id, placement: 'covered', reason: 'shown once, through its Work Board card' });
    });
    if (mode === 'strict') foldRepeatedLegacyRows(items, (it, lead) => {
      if (lookup && (it.linkRef === lookup.ref || it.id === lookup.representative)) lookup.representative = lead.id;
      deps.onPlacement?.({ source: it.source, id: it.id, placement: 'merged', reason: 'the same words and link as another row of this source: shown once with its count' });
    });
    sources = sources.map((s) => (providerFailed.has(s.id) && s.state === 'ok' ? { ...s, state: 'failed' } : s));
    const couldNotCheck = sources.filter((s) => s.state === 'failed').map((s) => s.label);
    if (lookup && !lookup.ours && agentRows.size) lookup.ours = rows.some(({ row, source }) =>
      rowRef(row, source) === lookup.ref && agentRows.has(JSON.stringify([source, toItem(row, source).id])));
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

  const owner = async (request?: Request, contract?: NeedsContract, origin?: NeedsReadOrigin, lookup?: Lookup, handsOff = currentHandsOff(deps)): Promise<Composed> => {
    const mode: ComposeMode = !deps.ownerCardCandidate ? 'legacy' : (contract ?? 'v2') === 'v2' ? 'strict' : 'filtered';
    if (mode !== 'strict') return compose(mode, handsOff, request, origin, lookup);
    const principalKey = strictPrincipal(request);
    strictInFlight.set(principalKey, (strictInFlight.get(principalKey) ?? 0) + 1);
    try { return await compose(mode, handsOff, request, origin, lookup, principalKey, ++strictReadSeq); } finally {
      const n = (strictInFlight.get(principalKey) ?? 1) - 1;
      if (n > 0) strictInFlight.set(principalKey, n); else { strictInFlight.delete(principalKey); sweepStrictGrace(now()); }
    }
  };

  const compose = async (mode: ComposeMode, handsOff: ReadonlySet<string>, request?: Request, origin?: NeedsReadOrigin, lookup?: Lookup, principalKey = '', seq = 0) => {
    const strict = mode === 'strict';
    const order = ++repairs.started;
    const startedAt = now();
    const known: Record<string, Rec> = strict ? {} : mode === 'legacy' && !lookup ? legacyKnown : { ...legacyKnown };
    const { needs: N, home: H } = await loadModels(dir);
    const t = now();
    const cache = new Map<string, Promise<Rec>>();
    const get = (p: string) => { let r = cache.get(p); if (!r) { r = deps.read(p, origin).then(consoleResult, () => ({ ok: false, reason: 'the server could not be reached' })); cache.set(p, r); } return r; };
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
    // Attach identities to fresh source rows only. Grace copies retain the identity they were built with.
    const boardSnapshot = ((known.workBoard?.results as Rec)?.wb as Rec)?.data as Rec;
    const cards = waitingCards(boardSnapshot);
    const docs = (((known['document-decisions']?.results as Rec)?.waiting as Rec)?.data as Rec)?.documents;
    const documents = new Map<string, string>();
    if (lookup && Array.isArray(docs) && docs.length >= 200) lookup.incomplete = true; // waitingOnOwner caps this source
    if (lookup && (boardSnapshot?.behind || (Array.isArray(boardSnapshot?.lanes) && boardSnapshot.lanes.some(l => l?.lane === 'waiting-on-you' && l.more > 0))))
      lookup.incomplete = true;
    if (Array.isArray(docs)) for (const doc of docs) if (doc?.id && doc.linkRef) documents.set(doc.id, doc.linkRef);
    const attach = (row: Rec, source: string) => {
      if (source === 'workBoard') {
        const card = cards.get(String((row.board as Rec)?.cardId));
        if (card) row.linkRef = cardRef(card);
      } else if (source === 'document-decisions' && Array.isArray(row.refs)) row.linkRef = documents.get(row.refs[0]);
    };
    let surfaced = N.surfacedNeeds(known, t, NEEDS_GRACE_MS, { raw: strict, identify: attach }) as { rows: Rec[]; pending: string[]; failed: string[]; built: string[] };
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
    // The accounts source also raises a missing-login row without a repair episode.
    // Use its own account id, never a sibling's status or the machine's policy.
    const heldAccount = (row: Rec) => {
      const id = (row.relogin as Rec)?.accountId;
      if (typeof id !== 'string' || !handsOff.has(id) || mode === 'legacy') return false;
      if (lookup && rowRef(row, 'accounts') === lookup.ref) lookup.elsewhere = true;
      deps.onVerdict?.({ mode, source: 'accounts', id: toItem(row, 'accounts').id,
        row: { ...row, handsOffNotice: true }, floor: false, result: undefined });
      return true;
    };
    if (strict && handsOff.size) surfaced.rows = surfaced.rows.filter(row => row.source !== 'accounts' || !heldAccount(row));
    if (mode === 'filtered') {
      // Overlapping reads keep their own account results even while a provider is awaiting a reply.
      if (order > legacyApplied) {
        legacyApplied = order;
        for (const key of Object.keys(legacyKnown)) if (!known[key]) delete legacyKnown[key];
        Object.assign(legacyKnown, known);
      }
      // The schema 1 noise filter (§1): the provider runs on each source row BEFORE rows are linked and combined, so a
      // merged row is made only of rows that are not hidden and never keeps a hidden row's words or link. A row merged
      // with a kept row therefore stays. Folded repair notices are checked separately below.
      const hidden = new Set<string>();
      if (handsOff.size && Array.isArray(known.accounts?.rows)) {
        (known.accounts.rows as Rec[]).forEach((row, i) => { if (heldAccount(row)) hidden.add(`accounts#${i}`); });
      }
      for (const { row, source, index } of freshRows) {
        if (hidden.has(`${source}#${index}`)) continue;
        let result: OwnerNeedsSourceResult = { legacy: true };
        // A provider that cannot answer keeps the row as today and names its source as not checked.
        try { result = await classify('filtered', toItem(row, source), row, source, undefined, freshRows, builtResults); } catch { providerFailed.add(source); }
        if (lookup && result === undefined && rowRef(row, source) === lookup.ref) lookup.ours = true;
        if (result === undefined) hidden.add(`${source}#${index}`);
      }
      // A failed source's grace copy is never classified, but the floor still applies: a row its own source flagged as
      // agent work does not come back to the owner while that source is failing.
      for (const s of all) {
        const id = s.id as string; const k = known[id];
        if (surfaced.built.includes(id) || !AGENT_WORK_FLAG_SOURCES.has(id) || !k || !Array.isArray(k.rows)) continue;
        (k.rows as Rec[]).forEach((r, index) => { if (flaggedAgentWork(id, r)) hidden.add(`${id}#${index}`); });
      }
      if (hidden.size) surfaced = N.surfacedNeeds(known, t, NEEDS_GRACE_MS, { raw: false, exclude: hidden, identify: attach }) as typeof surfaced;
    }
    const byKey = new Map<string, string>();
    if (lookup && !strict) for (const { row, source } of freshRows) {
      const ref = rowRef(row, source);
      if (ref) byKey.set(String(row.key), ref);
    }
    const attention = await get(homeReads[0]);
    const commitments = await get(homeReads[1]);
    const pool = await get(homeReads[2]);
    const names = pool.ok ? H.machineNames(pool) : {};
    const pd = pool.ok ? (pool.data as Rec) : null;
    const peers = pd && Array.isArray(pd.machines) ? (pd.machines as Rec[]).filter((m) => m && !m.isSelf && m.machineId !== pd.selfMachineId).length : null;
    const present = (top: Rec, items: Rec[]) => ({
      linkRef: attentionRef(top),
      ...N.repairNotice(top, items), ...(top.category === 'subscription-relogin' ? {
        repairOrigins: repairOrigins(items),
        namedRepairAccount: items.every(i => typeof i.conditionKey === 'string' && REPAIR_TARGET.test(i.conditionKey))
          ? REPAIR_TARGET.exec(String(top.conditionKey))?.[1] : undefined,
      } : {}),
    });
    const queue = H.buildNeeds(attention, t, names, present);
    // The list may fold several accounts into one title. Resolve the exact member before admission.
    const entries = (attention.data as Rec)?.items;
    let exactAttention = false;
    if (lookup && Array.isArray(entries)) {
      const matches = entries.filter(e => e?.status === 'OPEN' && attentionRef(e) === lookup.ref);
      const entry = matches.find(H.needsOperator) ?? matches[0];
      if (entry && !H.needsOperator(entry)) lookup.ours = true;
      else if (entry && Array.isArray(queue.all)) {
        exactAttention = true;
        const single = H.buildNeeds({ ok: true, data: { items: [entry] } }, t, names, present);
        queue.all = queue.all.map((r: Rec) => r.key === H.groupKey(entry) ? single.all[0] : r);
      }
    }
    const promised = H.buildPromised(commitments, t, peers);
    // Legacy clients with the filter off retain the console's original duplicate rule. With it on,
    // an unrelated visible account cannot stand in for a repair on a different machine.
    let answers: ReturnType<typeof repairAnswers> | undefined;
    if (mode !== 'legacy') {
      // Accounts can confirm or revoke a known repair even when attention has no list.
      const notices = Array.isArray(queue.all) ? queue.all : [];
      const accounts = freshRows.filter(r => r.source === 'accounts').map(r => r.row);
      const result = repairAnswers(repairs, order, startedAt, now(), notices, accounts,
        (known.accounts?.results ?? {}) as Record<string, Rec>, deps.machineId());
      answers = result;
      if (Array.isArray(queue.all)) queue.all = notices.filter((row: Rec) => {
        const ids = row.repairOrigins;
        if (row.stale || !/^subscription-relogin[|]/i.test(String(row.key)) || !Array.isArray(ids) || !ids.length) return true;
        // All copies must identify one account on their respective machines.
        const account = row.namedRepairAccount;
        const handsOffNotice = typeof account === 'string' && handsOff.has(account) &&
          ids.every(id => typeof id === 'string' && REPAIR_TARGET.exec(id)?.[1] === account);
        if (!handsOffNotice && !ids.every(id => result.ages.has(id))) return true;
        if (lookup && row.linkRef === lookup.ref) lookup[handsOffNotice ? 'elsewhere' : 'ours'] = true;
        const minutes = handsOffNotice ? -1 : ids.reduce((age, id) => Math.max(age, result.ages.get(id)!), -1);
        deps.onVerdict?.({ mode, source: 'attention', id: toItem(row, 'attention').id,
          row: { ...row, handsOffNotice, repairMinutes: minutes }, floor: false, result: undefined });
        return false;
      });
    }
    if (lookup && !strict) {
      for (const row of [...(queue.all ?? []), ...(promised.all ?? [])]) {
        const ref = row.action?.kind === 'promise' ? rowRef(row, 'promises') : row.linkRef;
        if (ref) byKey.set(row.key, ref);
      }
      for (const row of surfaced.rows) {
        const card = (row.card as Rec)?.id;
        if (card && byKey.get('need:work:' + card) === lookup.ref) lookup.representative = String(row.key);
      }
    }
    const combined = (strict ? {} : H.combineNeeds(queue, promised, surfaced, {
      repairsChecked: mode === 'filtered' || exactAttention,
      onCovered: lookup ? (row: Rec, lead: Rec) => {
        if (byKey.get(String(row.key)) === lookup.ref || row.key === lookup.representative) lookup.representative = String(lead.key);
      } : null,
    })) as Rec;

    // Which source each surfaced row came from: the rows each source produced on this read.
    const rowSource = new Map<string, string>();
    for (const s of all) { const k = known[s.id as string]; if (k && Array.isArray(k.rows)) for (const r of k.rows as Rec[]) rowSource.set(String(r.key), s.id as string); }
    const combinedRows = Array.isArray(combined.all) ? (combined.all as Rec[]) : [];
    if (lookup) for (const row of combinedRows) {
      if (Array.isArray(row.keys) && row.keys.some(k => byKey.get(k) === lookup.ref || k === lookup.representative))
        lookup.representative = String(row.key);
      if (row.key === lookup.representative) lookup.representative = clean(row.key, 240);
    }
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
    if (answers && (answers.missing.size || answers.incomplete)) {
      const source = sources.find(s => s.id === 'accounts');
      if (source) {
        const labels = [...answers.missing].map(machineId => machineId === deps.machineId() || machineId === 'self'
          ? 'this machine' : clean(H.machineLabel({ machineId }, names), 60));
        source.state = 'failed';
        source.label = labels.length ? 'the accounts on ' + [...new Set(labels)].join(', ') : NEED_SOURCE_LABELS.accounts;
      }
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
    return finish(rows, sources, [...new Set(notes)], mode, request, providerFailed, builtResults, lookup);
  };

  const team = async (board: NeedsSelfRead | null) => {
    const sources: NeedsAnswer['sources'] = [];
    let rows: Array<{ row: Rec; source: string }> = [];
    if (board === null) sources.push({ id: 'workBoard', label: NEED_SOURCE_LABELS.workBoard, state: 'not-for-viewer' });
    else {
      packagedConsole(dir);
      // @ts-expect-error TS7016: plain JS console model, typed any by design (a literal target: see loadModels).
      const { workBoardNeedRows } = await import('../../dashboard/console/work-model.js');
      const wb = consoleResult(board);
      const raw = workBoardNeedRows(wb) as Rec[] | null;
      const off = !wb.ok && /switched off/.test(String(wb.reason));
      sources.push({ id: 'workBoard', label: NEED_SOURCE_LABELS.workBoard, state: raw === null ? 'failed' : off ? 'off' : 'ok' });
      const cards = waitingCards(wb.data as Rec);
      rows = (raw || []).map((r) => ({ row: { ...r, linkRef: cardRef(cards.get(String(r.cardId)) ?? {}), action: { kind: 'href', href: r.href } }, source: 'workBoard' }));
    }
    for (const id of Object.keys(NEED_SOURCE_LABELS)) if (id !== 'workBoard') sources.push({ id, label: NEED_SOURCE_LABELS[id], state: 'not-for-viewer' });
    return finish(rows, sources, []);
  };

  return { owner, team };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ── The replay (needs-you-owner-source-adapters §9) ───────────────────────────────
/** Where a row ends up in one projection of the replay. */
/**
 * shown/admitted/kept-as-today: on the list. hidden: a known negative. diverted/held: admission sent it to the agent or held
 * it. covered: a Chief of Staff wait shown once, through its Work Board card. merged: folded into another row of the same
 * list (schema 1 combining). not-in-schema-1: a schema 2-only row (never on today's list). could-not-check: the provider could not answer; such a row stays on the list as today.
 * absent: none of these, which on a row shown today is a loss (`summary.unexplainedAbsentV1/V2`, must be 0).
 */
export type ReplayPlacement = 'shown' | 'admitted' | 'kept-as-today' | 'hidden' | 'diverted' | 'held' | 'covered' | 'merged' | 'not-in-schema-1' | 'could-not-check' | 'absent';
export interface ReplayRow {
  source: string;
  /** The row id, or `h:<digest>` for a source whose ids are request ids (§9: no request id in the output). */
  id: string;
  title: string;
  /** Gate off (today's list), the schema 1 noise filter (no header and in-place-v1), and schema 2 (in-place-v2). */
  today: ReplayPlacement;
  v1: ReplayPlacement;
  v2: ReplayPlacement;
  presentation?: string;
  /** Why the gate decided as it did: the floor, the provider's verdict, and the stored facts it read. */
  facts: Record<string, string | boolean | null>;
}
export interface ReplayAnswer {
  replay: true;
  generatedAt: string;
  machineId: string | null;
  /** The live flag. The replay builds the gated provider whatever it says. */
  flagOn: boolean;
  /** Device-bound admissions (owner trust changes) need the owner's phone; with none, such a row reads kept-as-today. */
  principal: 'no-device';
  projections: Record<'today' | 'v1' | 'v2', { count: number; complete: boolean; couldNotCheck: string[]; divertedCount?: number }>;
  summary: { rows: number; hiddenInV1: number; hiddenInV2: number; admittedInV2: number; keptInV2: number; heldInV2: number; divertedInV2: number; coveredInV2: number; onlyInFilter: number; unexplainedAbsentV1: number; unexplainedAbsentV2: number; withPersonHiddenV1: number; withPersonHiddenV2: number };
  notes: string[];
  rows: ReplayRow[];
}
/** A reason for every omission does not establish that the reason was right. */
export function recordOwnerAskPreservation({ flagOn, projections, summary }: ReplayAnswer): void {
  if (!flagOn || !projections.today.complete || !projections.v1.complete || !projections.v2.complete) return;
  if (summary.unexplainedAbsentV1 !== 0 || summary.unexplainedAbsentV2 !== 0 ||
      summary.withPersonHiddenV1 !== 0 || summary.withPersonHiddenV2 !== 0) return;
  try {
    featureEvidence.record('needsYou.ownerAdmission', {
      kind: 'fired', reason: 'owner-ask-preservation',
      context: { rows: summary.rows, hiddenInV1: summary.hiddenInV1, hiddenInV2: summary.hiddenInV2 },
    });
  } catch {
    // @silent-fallback-ok — Losing an evidence sample must never prevent the caller from inspecting the replay.
  }
}

/** Sources whose row ids carry the request id that approves them: digested in the replay output (§9). */
const REQUEST_ID_SOURCES = new Set(['trust-requests', 'approvals', 'action-approvals', 'shipping-approvals', 'secrets']);
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/**
 * The read-only replay (§9): what the owner-admission gate would do with this agent's live rows, for every client
 * contract, without switching it on. One set of source reads feeds every projection; each projection is built by a
 * fresh composer, so no live cache, grace copy or flag is touched, and no source is written. The provider is called with
 * no request, so it cannot mint a disclosure or admit a device-bound request; such a row reads kept-as-today, which is
 * visible. Request ids and account addresses are removed from the output.
 */
export async function composeOwnerAdmissionReplay(deps: ComposerDeps & { replayCandidate: NonNullable<NeedsDeps['ownerCardCandidate']>; flagOn: boolean }): Promise<ReplayAnswer> {
  const reads = new Map<string, Promise<NeedsSelfRead>>();
  const read = (p: string) => { let r = reads.get(p); if (!r) { r = deps.read(p); reads.set(p, r); } return r; };
  const shared = { read, repairs: { ...repairMemory(), automatic: new Map(deps.repairs?.automatic) }, consoleDir: deps.consoleDir, agentName: deps.agentName, machineId: deps.machineId, now: deps.now, pendingActionApprovals: deps.pendingActionApprovals };
  const verdicts = new Map<string, { mode: 'filtered' | 'strict'; row: Rec; floor: boolean; result: OwnerNeedsSourceResult | 'provider-failed' }[]>();
  const onVerdict: ComposerDeps['onVerdict'] = (v) => { const k = JSON.stringify([v.source, v.id]); verdicts.set(k, [...(verdicts.get(k) ?? []), v]); };
  const placements = new Map<string, { placement: 'diverted' | 'held' | 'covered' | 'merged'; reason: string }>();
  const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A schema 2 id may carry a clash suffix (`#<source>`, `#<source>3`, …): it is still this source row.
  const baseId = (source: string, id: string) => id.replace(new RegExp(`#${escapeRe(source)}\\d*$`), '');
  const onPlacement: ComposerDeps['onPlacement'] = (v) => { placements.set(JSON.stringify([v.source, baseId(v.source, v.id)]), { placement: v.placement, reason: v.reason }); };
  // The provider never receives the caller's request: no device principal reaches any adapter.
  const provider: NonNullable<NeedsDeps['ownerCardCandidate']> = (item, _request, context) => deps.replayCandidate(item, undefined, context);
  const today = await createFullComposer(shared).owner(undefined, 'v1');
  const placement = deps.placementRead?.();
  const gated = createFullComposer({ ...shared, placementRead: placement && (() => placement), ownerCardCandidate: provider, onVerdict, onPlacement });
  const v1 = await gated.owner(undefined, 'v1');
  const v2 = await gated.owner(undefined, 'v2');

  const rows = new Map<string, ReplayRow>();
  const keyOf = (source: string, id: string) => JSON.stringify([source, id]);
  // Some row ids are built from the row's title (attention groups), so addresses are removed from ids as well as titles.
  const safeId = (source: string, id: string) => (REQUEST_ID_SOURCES.has(source) || id.startsWith('approval:') ? `h:${createHash('sha256').update(id).digest('hex').slice(0, 12)}` : id.replace(EMAIL, '[account]'));
  const rowFor = (item: NeedItem) => {
    const k = keyOf(item.source, item.id);
    let r = rows.get(k);
    if (!r) {
      r = { source: item.source, id: safeId(item.source, item.id), title: clean(String(item.title).replace(EMAIL, '[account]'), TITLE_MAX), today: 'absent', v1: 'absent', v2: 'absent', facts: {} };
      rows.set(k, r);
    }
    return r;
  };
  for (const it of today.items) rowFor(it).today = 'shown';
  for (const it of v1.items) rowFor(it).v1 = 'shown';
  for (const it of v2.items) {
    const r = rowFor({ ...it, id: baseId(it.source, it.id) });
    r.v2 = it.legacy === true ? 'kept-as-today' : 'admitted';
    if (it.presentation) r.presentation = it.presentation;
  }
  // Rows the gate hid never reach a list: they come from the verdicts.
  for (const [k, vs] of verdicts) {
    const [source, id] = JSON.parse(k) as [string, string];
    const last = vs[vs.length - 1];
    let r = rows.get(k);
    if (!r) {
      r = { source, id: safeId(source, id), title: clean(String(last.row.main ?? '').replace(EMAIL, '[account]'), TITLE_MAX) || 'Something needs you', today: 'absent', v1: 'absent', v2: 'absent', facts: {} };
      rows.set(k, r);
    }
    for (const v of vs) {
      const verdict = v.row.handsOffNotice ? 'hidden: the named account is marked hands-off'
        : source === 'attention' && v.result === undefined && Array.isArray(v.row.repairOrigins)
        ? 'hidden: every named sign-in works again or its machine repairs it automatically' +
          (Number(v.row.repairMinutes) >= 0 ? ', last read ' + v.row.repairMinutes + ' min ago' : '')
        : v.floor ? 'hidden: the source flagged it agent work (ownerAction false)'
        : v.result === 'provider-failed' ? 'kept: the provider could not answer'
        : v.result === undefined ? 'hidden: a known negative from the source record'
        : v.result === null || isLegacyResult(v.result) ? 'kept as today' : `candidate: ${String((v.result as OwnerNeedsCandidate)?.presentation ?? 'unnamed')}`;
      r.facts[v.mode === 'filtered' ? 'v1Verdict' : 'v2Verdict'] = verdict;
      if (v.mode === 'filtered' && v.floor || v.mode === 'filtered' && v.result === undefined) { if (r.v1 === 'absent') r.v1 = 'hidden'; }
      if (v.mode === 'strict' && (v.floor || v.result === undefined)) { if (r.v2 === 'absent') r.v2 = 'hidden'; }
      // A provider that could not answer leaves the row on the list as today; the replay names it. A row that is NOT on
      // the list despite that stays absent (a loss is never relabelled), and the failure is kept in the facts.
      if (v.result === 'provider-failed') {
        r.facts[v.mode === 'filtered' ? 'v1ProviderFailed' : 'v2ProviderFailed'] = true;
        if (v.mode === 'filtered' && r.v1 === 'shown') r.v1 = 'could-not-check';
        if (v.mode === 'strict' && r.v2 === 'kept-as-today') r.v2 = 'could-not-check';
      }
    }
    const placed = placements.get(k);
    if (placed && r.v2 === 'absent') { r.v2 = placed.placement; r.facts.v2Placement = placed.reason; }
    // A source row with a verdict that is on no list by itself was folded into another row of that list.
    // A row with no schema 1 verdict (a schema 2-only source) was never on today's list at all.
    const inSchema1 = vs.some((v) => v.mode === 'filtered');
    if (r.today === 'absent') r.today = inSchema1 ? 'merged' : 'not-in-schema-1';
    // Never for a row shown today: removing rows before combining cannot fold away a kept row, so that is a loss.
    if (r.v1 === 'absent' && inSchema1 && r.today !== 'shown') r.v1 = 'merged';
    // The stored facts the gate read (never a request id, credential or free text beyond the title).
    const b = last.row.board && typeof last.row.board === 'object' ? last.row.board as Rec : null;
    const fact = (name: string, v: unknown) => { if (typeof v === 'boolean' || typeof v === 'string' && v.length <= 80) r!.facts[name] = v; else if (v === null) r!.facts[name] = null; };
    fact('ownerAction', last.row.ownerAction);
    fact('requiresUserAction', last.row.requiresUserAction);
    fact('waitKind', last.row.waitKind);
    if (b) { fact('boardServerOwned', b.serverOwned); fact('boardWaitKind', b.waitKind); fact('boardHasQuestion', b.hasQuestion); fact('boardWithPerson', b.withPerson); fact('cardId', b.cardId); }
  }
  const all = [...rows.values()].sort((a, b) => a.source.localeCompare(b.source) || a.id.localeCompare(b.id));
  const projection = (a: Composed) => ({ count: a.count, complete: a.complete, couldNotCheck: a.couldNotCheck, ...(a.divertedCount !== undefined ? { divertedCount: a.divertedCount } : {}) });
  return {
    replay: true,
    generatedAt: new Date(deps.now ? deps.now() : Date.now()).toISOString(),
    machineId: deps.machineId(),
    flagOn: deps.flagOn,
    principal: 'no-device',
    projections: { today: projection(today), v1: projection(v1), v2: projection(v2) },
    summary: {
      rows: all.length,
      hiddenInV1: all.filter((r) => r.today === 'shown' && r.v1 !== 'shown' && r.v1 !== 'could-not-check').length,
      hiddenInV2: all.filter((r) => r.v2 === 'hidden').length,
      admittedInV2: all.filter((r) => r.v2 === 'admitted').length,
      keptInV2: all.filter((r) => r.v2 === 'kept-as-today' || r.v2 === 'could-not-check').length,
      heldInV2: all.filter((r) => r.today === 'shown' && r.v2 === 'held').length,
      divertedInV2: all.filter((r) => r.today === 'shown' && r.v2 === 'diverted').length,
      coveredInV2: all.filter((r) => r.today === 'shown' && r.v2 === 'covered').length,
      onlyInFilter: all.filter((r) => r.today !== 'shown' && r.v1 === 'shown').length,
      unexplainedAbsentV1: all.filter((r) => r.today === 'shown' && r.v1 === 'absent').length,
      unexplainedAbsentV2: all.filter((r) => r.today === 'shown' && r.v2 === 'absent').length,
      // A card marked with-person that the gate hid: must be 0 before any live switch (needs-you-with-person-never-hidden).
      withPersonHiddenV1: all.filter((r) => r.facts.boardWithPerson === true && r.v1 === 'hidden').length,
      withPersonHiddenV2: all.filter((r) => r.facts.boardWithPerson === true && r.v2 === 'hidden').length,
    },
    notes: [
      'Each projection is built fresh, so a source whose read failed shows no grace rows here although the live list would keep its last good rows; such a source is named in couldNotCheck and its projection is incomplete.',
      'No device principal is used: an owner trust change the phone would admit in place reads kept-as-today here (both are visible).',
      'merged means folded into another row of the same list (schema 1 combining), never removed; a row shown today is never labelled merged.',
      'held, diverted and covered rows shown today leave the owner list by design; heldInV2, divertedInV2 and coveredInV2 count them for the human verdict.',
    ],
    rows: all,
  };
}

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
 * With the owner-admission gate on, one run makes the trip in both list formats, because the console reads schema 2
 * and older clients read schema 1: a run is good only when the need came back in each.
 */
export class NeedsCanary {
  private nonce: string | null = null;
  private st: NeedsCanaryStatus = { lastRunAt: null, lastOkAt: null, consecutiveMisses: 0, lastMiss: null, noticeRaised: false };
  constructor(private readonly deps: {
    /** `v2` asks for schema 2, the way an `in-place-v2` client does. */
    read: (path: string, contract: NeedsContract) => Promise<NeedsSelfRead>;
    /** The owner-admission gate is on, so schema 2 is served and is checked too. */
    gateOn?: boolean;
    now?: () => number; notice: (why: string) => void; cleared?: () => void;
  }) {}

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
    const older = await this.trip('v1');
    const newer = this.deps.gateOn ? await this.trip('v2') : null;
    const why = [older, newer && `in the newer list format, ${newer}`].filter(Boolean).join('; ') || null;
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

  /** One round trip in one list format: null when the synthetic need came back and was counted, else why not. */
  private async trip(contract: NeedsContract): Promise<string | null> {
    const nonce = `c${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    this.nonce = nonce;
    try {
      const r = await this.deps.read(`/needs?canary=${nonce}`, contract);
      const b = (r.body && typeof r.body === 'object' ? r.body : {}) as { schemaVersion?: unknown; items?: Array<{ id?: unknown }>; count?: unknown; truncated?: unknown };
      if (r.status !== 200) return `the read answered ${r.status || 'nothing'}`;
      if (this.deps.gateOn && b.schemaVersion !== (contract === 'v2' ? 2 : NEEDS_SCHEMA_VERSION)) return 'the read answered in the wrong format';
      if (!Array.isArray(b.items) || !b.items.some((i) => i && i.id === `canary:${nonce}`)) return 'the synthetic need did not come back in the list';
      // The count covers every row, and only a list cut to one page may count more than it carries.
      if (!Number.isInteger(b.count) || (b.count as number) < b.items.length || (b.truncated !== true && b.count !== b.items.length)) return 'the count does not match the list';
      return null;
    } catch (err) {
      // @silent-fallback-ok — not silent: the failed read is the miss being counted, and two in a row raise the notice
      return `the read failed: ${err instanceof Error ? err.message : String(err)}`;
    } finally { this.nonce = null; }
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

// Keep one opaque key per exact question. The underlying request, deadline and read position never change.
const REMINDABLE = new Set(['attention', 'workBoard', 'document-decisions', 'plans']);
export function reminderRef(item: NeedItem): string | null {
  const waiting = item.source === 'chief-of-staff' && /^(?:need:)?cos:waiting:/.test(item.id) && !!item.waitEpisode;
  if (!waiting && !REMINDABLE.has(item.source)) return null;
  return 'later:' + createHash('sha256').update(JSON.stringify([
    item.source, item.id, item.waitEpisode, item.refs, item.action, item.alsoOpens?.href, item.headSha,
    item.title, item.why, item.detail, item.card?.id,
  ])).digest('hex');
}

export function inboxPageSource(answer: Composed, store: NeedsDeps['inboxMarkers'], later: boolean, now: number): Composed {
  const available = !!store?.inboxReady();
  const active: NeedItem[] = [];
  const deferred: NeedItem[] = [];
  for (const item of answer.items) {
    if (!available || !store) { active.push(item); continue; }
    const ref = reminderRef(item);
    if (!ref) { active.push(item); continue; }
    const choice = store.inboxChoice(ref);
    const until = choice?.until && choice.until > now ? choice.until : null;
    (until ? deferred : active).push({ ...item, reminder: { ref, changedMs: choice?.changedMs ?? 0, until } });
  }
  const showingLater = later && deferred.length > 0;
  const items = showingLater ? deferred : active;
  return { ...answer, items, count: items.length, truncated: items.length > NEEDS_MAX_ITEMS,
    inbox: { active: active.length, later: deferred.length, showingLater, available } };
}

// Never infer settlement from absence. Only an owner miss may consult the source histories.
async function missedRequest(deps: NeedsDeps, lookup: Lookup, answer: Composed, origin: NeedsReadOrigin) {
  if (lookup.held) return 'could-not-check'; // still waits for the owner: neither handled nor settled, whatever an earlier one was
  if (lookup.ours) return 'ours';
  if (lookup.elsewhere) return 'not-found'; // its account is handled by somebody else: not by this agent, and not done
  const ref = lookup.ref;
  let incomplete = !answer.complete || !!lookup.incomplete || !!answer.couldNotCheckApprovalCount;
  try {
    if (answer.sources.some(s => s.id === 'workBoard' && s.state !== 'off')) {
      const board = deps.workHistory?.();
      if (deps.workHistory && !board) incomplete = true;
      for (const id of board?.cardIds() ?? []) {
        const card = board?.view(id)?.card;
        if (!card?.created || card.redacted) continue;
        const key = 'work:' + id;
        const closed = card.done || card.archives.length > 0;
        if (closed && needRef(key) === ref) return 'settled';
        for (const q of card.questions) {
          if ((closed || q.state === 'answered' || q.state === 'replaced') && needRef(key + ':question:' + q.id) === ref) return 'settled';
        }
        if ((closed || card.mirror?.cleared) && card.mirror?.waitRef &&
            needRef(key + ':wait:' + waitEpisodeId(card.mirror.waitRef)) === ref) return 'settled';
        if ((closed || card.approvalValid) && needRef(key + ':approve:' + card.materialHash) === ref) return 'settled';
        if (card.taps.some(t => t.action === 'approve' && t.materialHash && needRef(key + ':approve:' + t.materialHash) === ref)) return 'settled';
      }
    }
  } catch { incomplete = true; } // @silent-fallback-ok — a missing history is reported as could-not-check
  try {
    if (answer.sources.some(s => s.id === 'document-decisions' && s.state !== 'off') && deps.settledDocument?.(ref)) return 'settled';
  } catch { incomplete = true; } // @silent-fallback-ok — a missing history is reported as could-not-check
  try {
    const history = consoleResult(await deps.read('/attention?scope=pool', origin));
    const data = history.data as Rec;
    if (Array.isArray(data?.items)) {
      if (data.items.some(e => e && (e.status === 'DONE' || e.status === 'WONT_DO') && attentionRef(e) === ref)) return 'settled';
      const failed = (data.pool as Rec)?.failed;
      if (Array.isArray(failed) && failed.length) incomplete = true;
    } else if (history.reason !== 'switched off on this agent') incomplete = true;
  } catch { incomplete = true; } // @silent-fallback-ok — a missing history is reported as could-not-check
  return incomplete ? 'could-not-check' : 'not-found';
}

export function mountNeedsRoutes(router: Router, deps: NeedsDeps & { canary?: NeedsCanary }): void {
  const repairs = repairMemory();
  const composer = createFullComposer({ ...deps, repairs });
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
  let inFlight: { marks: string; build: Promise<Snapshot> } | null = null;
  let last: { at: number; first: Snapshot; order: number; marks: string } | null = null;
  const ownerFresh = (origin: NeedsReadOrigin, reuse = false) => {
    // A lifted, expired or unreadable mark must also invalidate a cached first page.
    const handsOff = currentHandsOff(deps);
    const marks = JSON.stringify([...handsOff].sort());
    if (reuse && last && last.marks === marks && last.order >= repairs.removed &&
      now() - last.at < NEEDS_CACHE_MS && [...repairs.automatic.values()].every(at => now() >= at && now() - at <= REPAIR_GRACE_MS)) return last.first;
    if (inFlight?.marks !== marks) {
      // Schema 1 (gate off, or the gate's noise filter) is the same for every owner: whether a row is hidden
      // never depends on who asks, so this shared answer and its cache serve every schema 1 owner read.
      // SEAM (Design Standards ruling 2026-11-30): this shared cache may hold only hidden verdicts that do not depend
      // on the principal. The provider is called here with no request, so it cannot read one. Any hidden check that
      // reads the device principal (who is asking, which device, which person) must bypass this cache and compose
      // per request, as the in-place-v2 path does; otherwise one reader's verdict would be served to another.
      // E2E-PAIRING: EXEMPT — comment only at this seam; the cache behaviour is proven in tests/unit/needs-owner-source-adapters.test.ts.
      const order = repairs.started + 1;
      const build: Promise<Snapshot> = composer.owner(undefined, 'v1', origin, undefined, handsOff).then(snapshot).then((full) => {
        if (!last || order > last.order) last = { at: now(), order, marks, first: { ...full, answer: page(full.answer, 0) } };
        return full;
      }).finally(() => { if (inFlight?.build === build) inFlight = null; });
      inFlight = { marks, build };
    }
    return inFlight.build;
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
      const caller = principalOf(req);
      const appBuild = role === 'owner' && caller.kind === 'device' ? deps.appBuildFor?.(caller.deviceId) : undefined;
      const origin: NeedsReadOrigin = req.path.toLowerCase().startsWith('/mobile/') ? 'mobile-needs' : 'needs';
      const cursor = req.query.cursor;
      const ref = req.query.ref;
      if (ref !== undefined) {
        if (cursor !== undefined || typeof ref !== 'string' || !/^[0-9a-f]{32}$/.test(ref)) {
          res.status(400).json({ error: 'needs-ref-invalid' }); return;
        }
        const lookup: Lookup = { ref };
        if (role === 'owner') restoreRepairs(repairs, req.app.locals.stateDir, now());
        // Neither the cached page nor a shared list build carries this reader's fold decisions.
        const answer = role === 'owner'
          ? await composer.owner(strict ? req : undefined, contract, origin, lookup)
          : await composer.team(teamMayReadBoard(req) ? deps.boardFor(req) : null);
        const item = answer.items.find(i => i.linkRef === ref) ??
          answer.items.find(i => i.id === lookup.representative);
        const state = item ? 'open' : role === 'owner' ? await missedRequest(deps, lookup, answer, origin)
          : answer.complete ? 'not-found' : 'could-not-check';
        res.json({ schemaVersion: answer.schemaVersion, generatedAt: answer.generatedAt,
          viewer: { role, ...(appBuild ? { appBuild } : {}) }, request: item ? { state, item } : { state } });
        return;
      }
      // Four bytes of page position plus a 32-byte signature, encoded without padding.
      const cursorBytes = typeof cursor === 'string' && /^[A-Za-z0-9_-]{48}$/.test(cursor) ? Buffer.from(cursor, 'base64url') : null;
      const start = cursorBytes?.readUInt32BE(0) ?? 0;
      if (cursor !== undefined && (!cursorBytes || start % NEEDS_MAX_ITEMS !== 0)) {
        res.status(400).json({ error: 'needs-cursor-invalid' }); return;
      }
      const synthetic = cursor === undefined && role === 'owner' && deps.canary ? deps.canary.synthetic(req.query.canary) : null;
      // In schema 2 it is a plain link row, typed like every other row kept as today.
      const canaryRow: NeedItem | null = synthetic && strict ? { ...synthetic, legacy: true, parser: NEEDS_LEGACY_PARSER } : synthetic;
      const inbox = role === 'owner' && !canaryRow && (req.query.inbox === 'active' || req.query.inbox === 'later');
      if (role === 'owner') restoreRepairs(repairs, req.app.locals.stateDir, now());
      let full = role === 'owner'
        ? strict
          ? snapshot(await composer.owner(req, 'v2', origin))
          : await ownerFresh(origin, !inbox && !cursorBytes && !canaryRow)
        : snapshot(await composer.team(teamMayReadBoard(req) ? deps.boardFor(req) : null));
      if (inbox) {
        full = snapshot(inboxPageSource(full.answer, deps.inboxMarkers, req.query.inbox === 'later', now()));
        full.digest += ':' + req.query.inbox;
      }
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
      // Ladder evidence (needsYou.ownerAdmission, `negotiated-owner-read`): one row per in-place-v2 owner page that
      // the gate actually delivered as a schema 2 body: a GET answered 200 whose response finished. A HEAD (Express
      // routes it here and strips the body), a conditional GET answered 304, or a reader that went away before the
      // body was sent delivered no list, so none is a sample. Best effort: a failed append drops the sample, never
      // the answer. The replay separately records owner-ask-preservation after checking all three projections.
      // E2E-PAIRING: EXEMPT — no route added; one evidence row on an existing read, proven through the mounted handler in
      // tests/unit/needs-owner-source-adapters.test.ts; GET /needs stays covered by tests/e2e/needs-read-alive.test.ts.
      // The canary's own trip is not a client reading its list, so it is no sample either.
      if (strict && !canaryRow && req.method === 'GET') {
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
  const remind = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (res.locals.dashboardScopedSession !== true && !deps.inboxOwner?.(req)) { res.status(403).json({ error: 'owner-dashboard-required', proof: 'sign-in' }); return; }
    const store = deps.inboxMarkers;
    if (!store?.inboxReady()) { res.status(503).json({ error: 'inbox-unavailable' }); return; }
    const { ref, changedMs, until } = req.body ?? {};
    if (typeof ref !== 'string' || !Number.isSafeInteger(changedMs) || (until !== null && (!Number.isSafeInteger(until) || until <= now()))) {
      res.status(400).json({ error: 'invalid-reminder' }); return;
    }
    try {
      restoreRepairs(repairs, req.app.locals.stateDir, now());
      const strict = deps.ownerCardCandidate && req.get('X-Instar-Needs-Contract') === NEEDS_CONTRACT_V2;
      const current = strict ? await composer.owner(req, 'v2', 'needs') : (await ownerFresh('needs')).answer;
      if (current.items.filter(item => reminderRef(item) === ref).length !== 1) {
        res.status(409).json({ error: 'question-changed' }); return;
      }
      const status = store.changeInbox(ref, until, changedMs);
      if (status !== 'saved') {
        res.status(status === 'stale' ? 409 : status === 'invalid' ? 400 : 503).json({ error: status }); return;
      }
      res.json({ reminder: store.inboxChoice(ref) });
    } catch (err) {
      res.status(503).json({ error: 'inbox-unavailable', detail: clean(operatorError(err), 200) });
    }
  };
  router.post('/needs/reminder', remind);
  router.post('/mobile/needs/reminder', ownerDeviceOnly, remind);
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
  // The read-only replay (§9): the agent's own bearer token only; never a phone, a browser device or a team person.
  // Built whatever the flag says, from fresh composers sharing one set of source reads; no cache, flag or source is written.
  // A complete replay with the filter on can append one counts-only preservation sample.
  router.get('/needs/owner-admission/replay', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.bearerOk(req)) { res.status(403).json({ error: 'needs-replay-bearer-only', detail: "Only this agent's own token may run the replay." }); return; }
    if (!deps.replayCandidate) { res.status(503).json({ error: 'needs-replay-unavailable', detail: 'The owner-admission provider is not built on this server.' }); return; }
    try {
      const answer = await composeOwnerAdmissionReplay({ ...deps, repairs, replayCandidate: deps.replayCandidate, flagOn: !!deps.ownerCardCandidate });
      if (req.method === 'GET') recordOwnerAskPreservation(answer);
      res.json(answer);
    } catch (err) {
      res.status(500).json({ error: 'needs-replay-failed', detail: clean(operatorError(err), 200) });
    }
  });
  router.get('/needs', handle);
  router.get('/mobile/needs', handle);
}
