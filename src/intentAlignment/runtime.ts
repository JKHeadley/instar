/**
 * User Intent Alignment runtime wiring (docs/specs/user-intent-alignment.md §14 "Shipping").
 *
 * Builds the store, intake, review, catch-up and key exchange from the server's existing pieces and chains intake
 * onto the acceptance hooks (previous callback first). Lives outside server.ts and AgentServer so neither boot
 * function grows. The switch is `userIntentAlignment.enabled`, resolved by the development-agent gate and read live:
 * turning it off stops the writers; records stay readable.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveDevAgentGate } from '../core/devAgentGate.js';
import { redactForLiveTail } from '../core/liveTailRedaction.js';
import { judgedInput } from '../core/judgedInputCapture.js';
import { DP_INTENT_ALIGNMENT_JUDGE } from '../data/provenanceCoverage.js';
import { LlmQueue } from '../monitoring/LlmQueue.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { auditWriter } from '../monitoring/ownedRepos/wiring.js';
import { RepeatNotices } from './RepeatNotices.js';
import { localDate } from '../orders/orderModel.js';
import { IntentStore } from './IntentStore.js';
import { SourceKeyStore } from './SealedQuotes.js';
import { IntentIntake } from './IntentIntake.js';
import { IntentReview, type CommitmentView, type ProjectView } from './IntentReview.js';
import { IntentReads } from './IntentReads.js';
import { IntentCatchUp, fromTelegram, fromSlack, fromApp, appConversationKey } from './IntentCatchUp.js';
import { SourceKeyExchange } from './SourceKeyExchange.js';
import type { IdentifyDeps } from './identifySource.js';
import type { Tier } from './IntentJudges.js';
import type { IntelligenceProvider } from '../core/types.js';

export const INTENT_LLM_COMPONENT = 'intent-alignment';
// Only the five request judgments. Screen selection shares the queue but is a separate check.
const intentJudges = new Set(['intent-intake', 'intent-intake-rejudge', 'intent-capture', 'intent-state', 'intent-rank', 'intent-merge']);

/** $10 a day until seven days are measured (Fixed limits), then twice the trailing mean, never above the grant. */
export const START_BUDGET_CENTS = 1000;
export const GRANT_CAP_CENTS = 5000;
const EST_CENTS: Record<Tier, number> = { fast: 0.3, frontier: 3 };
/** A replica commitment view older than this is not fresh: "no matching commitment" is then unknown (§4). */
export const COMMITMENT_FRESH_MS = 6 * 3_600_000;

export interface IntentAlignmentConfig {
  enabled?: boolean;
  dailyBudgetCents?: number;
  repo?: string;
  timeZone?: string;
  repeatNotice?: { enabled?: boolean; dryRun?: boolean };
}

/** On for an agent with an owner channel, resolved through the development-agent gate (fleet rung flips the default). */
export function intentAlignmentEnabled(config: { userIntentAlignment?: IntentAlignmentConfig; developmentAgent?: boolean } | undefined, hasOwnerChannel: boolean): boolean {
  return hasOwnerChannel && resolveDevAgentGate(config?.userIntentAlignment?.enabled, config);
}

/** An agent with an owner channel: an enabled Telegram or Slack adapter, or native app conversations. */
export function hasOwnerChannel(config: { messaging?: Array<{ type: string; enabled: boolean }>; mobile?: { native?: { enabled?: boolean } } } | undefined): boolean {
  return (config?.messaging ?? []).some((m) => m.enabled !== false && (m.type === 'telegram' || m.type === 'slack')) || config?.mobile?.native?.enabled === true;
}

/**
 * Adds both intent stores to the resolved state-sync stores whenever the feature is on and the journal runs. Forced on
 * with the feature, never behind a `multiMachine.stateSync.*` flag (§2). Off: the stores pass through unchanged.
 */
export function withIntentAlignmentStores<T extends object>(resolved: T | undefined, on: boolean): T | undefined {
  if (!on) return resolved;
  return { ...(resolved ?? {}), intentRequests: { enabled: true }, intentReceipts: { enabled: true } } as unknown as T;
}

/** Seams only server.ts holds (journal reader, lease, mesh). Set before AgentServer starts the runtime. */
export interface IntentServerSeams {
  holdsLease: () => boolean;
  loadReplicas?: (store: string) => Array<{ origin: string; data: Record<string, unknown>; hlcPhysical: number; hlcLogical?: number; hlcNode?: string }>;
  meshSend?: (machineId: string, cmd: unknown) => Promise<unknown>;
  peers?: () => string[];
  machines?: () => string[];
  ownPrivateKey?: () => crypto.KeyObject | null;
  publicKeyOf?: (machineId: string) => string | null;
  emit?: (store: string, recordKey: string, build: (hlc: never, origin: string, observed?: never) => Record<string, unknown> | null) => { outcome: string };
}
let serverSeams: IntentServerSeams | null = null;
/** Merges: the journal seams and the mesh seams are set at different points of boot. */
export function setIntentServerSeams(s: Partial<IntentServerSeams>): void { serverSeams = { holdsLease: () => true, ...(serverSeams ?? {}), ...s }; }

let current: IntentAlignmentRuntime | null = null;
export function getIntentAlignmentRuntime(): IntentAlignmentRuntime | null { return current; }

/** The mesh handler for `intent-source-key` (registered always; a clean refusal while the feature is off). */
export function intentKeyVerbHandler(cmd: unknown, sender: string): unknown {
  // Switched off (live), the verb neither stores nor serves keys: off stops every writer.
  return current?.exchange && current.enabled() ? current.exchange.handle(cmd, sender) : { ok: false, reason: 'intent-alignment-off' };
}

type Row = { messageId?: unknown; topicId?: unknown; [k: string]: unknown };

/** The review's projects: every registry record, then each project the Chief of Staff tracks (the Work list's rows with actions). */
export function projectViews(registry: unknown, work: unknown, isConfined: (conversationKey: string) => boolean = () => false): ProjectView[] {
  const out: ProjectView[] = [];
  // The first line of what it is for. A project of a confined conversation has none here, so that no other request's judge reads it.
  const goalOf = (text: unknown, title: unknown, ck: string | null): string | null => (ck && isConfined(ck) ? null : String(text || title || '').split('\n')[0].replace(/^Aim:\s*/i, '').trim().slice(0, 160) || null);
  for (const it of ((registry as { items?: Row[] })?.items ?? [])) {
    const topic = typeof it.topicId === 'number' ? it.topicId : typeof it.telegramTopicId === 'number' ? it.telegramTopicId : null;
    const ck = typeof it.conversationKey === 'string' ? it.conversationKey : topic !== null ? `telegram:${topic}` : null;
    const home = ck ?? (typeof it.telegramTopicId === 'string' && /^-?\d+$/.test(it.telegramTopicId) ? `telegram:${it.telegramTopicId}` : null);
    // The same single registry reference used by the Work list. Keep the target
    // even when closed so the old project is not offered again.
    const targets: string[] = (Array.isArray(it.links) ? it.links : []).flatMap((link) =>
      typeof link?.ref === 'string' && link.ref.startsWith('now-part-of:') ? [link.ref.slice('now-part-of:'.length)] : []);
    out.push({ ...(targets.length === 1 && targets[0] ? { partOf: targets[0] } : {}), key: String(it.id ?? it.slug ?? it.title ?? ''), title: String(it.title ?? it.name ?? it.id ?? ''), conversationKey: ck, home, goal: goalOf(it.description, it.title, home), session: typeof it.sessionName === 'string' ? it.sessionName : null, priority: typeof it.priority === 'number' ? it.priority : it.priority === 'high' ? 2 : it.priority === 'low' ? 0 : 1, active: it.status === undefined || it.status === 'active' || it.status === 'in-progress' });
  }
  for (const it of ((work as { projects?: Row[] })?.projects ?? [])) {
    // A row without actions is a registry project nobody tracks: the first list holds it already.
    if (it.actions === undefined) continue;
    const ck = typeof it.conversationKey === 'string' ? it.conversationKey : null;
    if (ck && out.some((x) => x.conversationKey === ck)) continue;
    out.push({ key: String(it.key ?? it.conversationKey ?? it.title ?? ''), title: String(it.title ?? ''), conversationKey: ck, goal: goalOf(it.goal, it.title, ck), session: null, priority: it.priority === 'high' ? 2 : it.priority === 'low' ? 0 : 1, active: it.parked !== true });
  }
  // The page gives `paused` only with the owner's own message; a pause without one does not count here.
  const paused = new Set(((work as { projects?: Row[] })?.projects ?? []).filter((it) => it.paused).map((it) => it.conversationKey));
  return out.filter((x) => x.key).map((x) => (paused.has(x.home ?? x.conversationKey ?? '') ? { ...x, pausedByOwner: true } : x));
}

export interface RuntimeDeps {
  evolution?: import('../core/EvolutionManager.js').EvolutionManager;
  config: { stateDir: string; port: number; authToken?: string; developmentAgent?: boolean; userIntentAlignment?: IntentAlignmentConfig; timezone?: string };
  liveConfig?: { get<T>(path: string, fallback: T): T };
  machineId: string;
  telegram?: { onMessageLogged: ((e: never) => void) | null; getChatId?: () => string; getOwnerUserId?: () => number | null } | null;
  telegramLogPath?: () => string | null;
  slack?: { onMessageLogged: ((e: never) => void) | null; getLogPath?: () => string } | null;
  appStore?: {
    addAppendListener: (fn: (ev: never, how: { replicated: boolean }) => void) => () => void;
    messageIndexPage?: (beforeRow: number | null, limit: number) => Array<{ row: number; canonicalKey: string; eventId: string }>;
    getMessageEvent?: (conversationKey: string, messageId: string) => { eventId: string } | null;
    getEvent?: (conversationKey: string, eventId: string) => unknown;
  } | null;
  identity: IdentifyDeps;
  isConfined: (conversationKey: string) => boolean;
  intelligence?: (IntelligenceProvider & {
    previewPrimary?(component: string): { framework: NonNullable<IntelligenceProvider['defaultFramework']> } | null;
  }) | null;
  /** MessageRouter.send for the one handoff message. */
  sendMessage?: (toSession: string, subject: string, body: string, episodeId: string) => Promise<boolean>;
  /** Write/update the owner-only summary document. */
  upsertDocument?: (docId: string | null, title: string, markdown: string) => Promise<{ id: string; url: string | null } | null>;
  documentsIn?: (conversationKey: string, sinceIso: string) => Array<{ id: string; title: string; createdAt: string }>;
  documentTitle?: (id: string) => string | null;
  devicesOf?: (personKey: string) => Array<{ deviceId: string; appBuild: string | null }>;
  sessions: () => Array<{ name: string; tmuxSession: string; status: string; telegramTopicId?: number; slackChannelId?: string; memoryPlaceInput?: { memoryPlaceKey?: string } }>;
  /** The Chief of Staff's one-line decision path (a handoff to its session). */
  chiefOfStaffSession?: () => string | null;
  chiefOfStaffChat?: () => string | null;
  gh?: (args: string[]) => Promise<unknown>;
  latestRelease?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  jevShadow?: (state: string, incumbent: boolean) => void;
  now?: () => number;
  /** A deletion reached this machine: the decision log drops the text its checks were shown. */
  clearJudgedText?: () => void;
  /** Testing: run timers? Production true. */
  timers?: boolean;
}

export interface IntentAlignmentRuntime {
  store: IntentStore;
  keys: SourceKeyStore;
  intake: IntentIntake;
  review: IntentReview;
  repeats: RepeatNotices;
  catchUp: IntentCatchUp;
  exchange: SourceKeyExchange | null;
  enabled: () => boolean;
  stop: () => void;
  /** Delete path: a deleted conversation's sources lose their keys everywhere; tombstones stop re-creation. */
  forgetConversation: (conversationKey: string) => number;
  spentTodayCents: () => number;
  budgetCents: () => number;
  status: () => Record<string, unknown>;
}

function dayOf(ms: number): string { return new Date(ms).toISOString().slice(0, 10); }

export function startUserIntentAlignment(d: RuntimeDeps): IntentAlignmentRuntime {
  const now = d.now ?? Date.now;
  const cfg = (): IntentAlignmentConfig => d.liveConfig?.get<IntentAlignmentConfig | undefined>('userIntentAlignment', undefined) ?? d.config.userIntentAlignment ?? {};
  const enabled = () => resolveDevAgentGate(cfg().enabled, d.config);
  const repeatEnabled = () => cfg().repeatNotice?.enabled === true;
  const seams = serverSeams;
  const store = new IntentStore({ stateDir: d.config.stateDir, machineId: d.machineId, now, emit: seams?.emit as never, loadReplicas: seams?.loadReplicas });
  const keys = new SourceKeyStore(d.config.stateDir, () => store.withdrawn(), () => d.clearJudgedText?.());
  const exchange = seams?.meshSend && seams.ownPrivateKey && seams.publicKeyOf && seams.peers
    ? new SourceKeyExchange({ keys, ownPrivateKey: seams.ownPrivateKey, publicKeyOf: seams.publicKeyOf, peers: seams.peers, send: (m, c) => seams.meshSend!(m, c) })
    : null;

  // Budget (§14): pool spend from replicated spend rows; each machine enforces against the pool total.
  const spendRows = () => store.fold(true).spend;
  const spentTodayCents = () => spendRows().filter((r) => r.day === dayOf(now())).reduce((n, r) => n + r.cents, 0);
  const budgetCents = () => {
    const owner = cfg().dailyBudgetCents;
    if (typeof owner === 'number' && owner > 0) return Math.min(owner, GRANT_CAP_CENTS);
    const byDay = new Map<string, number>();
    for (const r of spendRows()) if (r.day < dayOf(now())) byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.cents);
    const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 7);
    if (days.length < 7) return START_BUDGET_CENTS;
    const mean = days.reduce((n, [, c]) => n + c, 0) / days.length;
    return Math.max(100, Math.min(GRANT_CAP_CENTS, Math.round(mean * 2)));
  };
  let ownSpendToday = { day: dayOf(now()), cents: store.fold(false).spend.find((r) => r.machineId === d.machineId && r.day === dayOf(now()))?.cents ?? 0 };
  const recordSpend = (cents: number) => {
    const day = dayOf(now());
    if (ownSpendToday.day !== day) ownSpendToday = { day, cents: 0 };
    ownSpendToday.cents += cents;
    store.put({ t: 'spend', machineId: d.machineId, day, cents: Math.round(ownSpendToday.cents * 100) / 100 });
  };
  const queue = new LlmQueue({ maxConcurrent: 2, interactiveReservePct: 0, maxDailyCents: GRANT_CAP_CENTS });
  const ask = async (prompt: string, tier: Tier, component: string, timeoutMs?: number): Promise<string> => {
    if (!d.intelligence) throw new Error('no-intelligence-provider');
    const est = EST_CENTS[tier];
    // A refusal defers, never drops: callers keep the work pending.
    if (spentTodayCents() + est > budgetCents()) throw new Error('intent-budget-deferred');
    const provider = d.intelligence;
    const capture = component === 'intent-capture';
    let pinnedFramework = provider.defaultFramework;
    if (capture && provider.previewPrimary) {
      const route = provider.previewPrimary('intent-alignment/intent-capture');
      if (!route) throw new Error('intent-capture-provider-unavailable');
      pinnedFramework = route.framework;
    }
    if (capture && !(pinnedFramework ? provider.subscriptionOn?.(pinnedFramework) : provider.singleSubscription)) {
      throw new Error('intent-capture-provider-unavailable');
    }
    const deadline = timeoutMs === undefined ? undefined : Date.now() + timeoutMs;
    const controller = new AbortController();
    // Kept before the wait in the queue: the copy must carry the time at which the words were read, so that a
    // deletion during the wait still finds it.
    const provenance = intentJudges.has(component)
      ? { decisionPoint: DP_INTENT_ALIGNMENT_JUDGE, context: { judge: component, ...judgedInput({ prompt }) } } : undefined;
    const work = queue.enqueueMetered({
      component: INTENT_LLM_COMPONENT, estimatedInputTokens: Math.ceil(prompt.length / 4), maxOutputTokens: 800, estimatedCostCents: est,
      hourly: { requests: 2_000 }, daily: { requests: 20_000, inputTokens: 40_000_000, outputTokens: 4_000_000, costCents: GRANT_CAP_CENTS },
      run: async (signal) => {
        const remaining = deadline === undefined ? undefined : deadline - Date.now();
        if (remaining !== undefined && (remaining <= 0 || controller.signal.aborted)) throw new Error('intent-capture-timeout');
        let substituted = false;
        const answer = await provider.evaluate(prompt, {
          ...(capture ? { pinnedFramework, singleSubscription: true, strictModelPin: true,
            onModel: (info: { framework?: string; fastPaused?: true }) => {
              if (info.fastPaused || (pinnedFramework && info.framework && info.framework !== pinnedFramework)) substituted = true;
            } } : {}),
          ...(component === 'intent-intake' ? { timeoutMs: 60_000 } : {}),
          ...(remaining === undefined ? {} : { timeoutMs: remaining }),
          model: tier === 'frontier' ? 'capable' : 'fast', temperature: 0, maxTokens: 800,
          signal: deadline === undefined ? signal : AbortSignal.any([signal, controller.signal]),
          ...(provenance ? { provenance } : {}),
          noLocalTools: true, attribution: { component: `intent-alignment/${component}` /* literal base: the attribution wiring scan reads it as written; equals INTENT_LLM_COMPONENT */ } } as never);
        if (substituted) throw new Error('intent-capture-substitution');
        return answer;
      },
    });
    // Metered admission can wait. Expire the caller even if a provider ignores cancellation.
    let timer: NodeJS.Timeout | undefined;
    try {
      const out = deadline === undefined ? await work : await Promise.race([work, new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('intent-capture-timeout'));
        }, Math.max(0, deadline - Date.now()));
      })]);
      if (deadline !== undefined && Date.now() >= deadline) throw new Error('intent-capture-timeout');
      recordSpend(est);
      return out;
    } finally { if (timer) clearTimeout(timer); }
  };

  // Old messages use at most half of the day's budget, so a message written today is still judged today.
  const budgetForOld = (reserve = 0) => {
    const left = budgetCents() / 2 - spentTodayCents();
    return left > 0 && left >= reserve;
  };

  const scrub = (t: string) => redactForLiveTail(t).text;
  const timeZone = () => cfg().timeZone ?? d.config.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  const intake = new IntentIntake({
    store, keys, identify: d.identity, scrub, ask, now, timeZone, isConfined: d.isConfined, enabled,
    onKeyCreated: (sk) => exchange?.queue(sk), fetchKey: exchange ? (sk) => exchange.fetch(sk) : undefined,
    repeatMode: () => !repeatEnabled() ? undefined : cfg().repeatNotice?.dryRun === false ? 'live' : 'practice',
    jevShadow: d.jevShadow, log: (e, x) => console.log(`  [intent] ${e} ${JSON.stringify(x)}`),
  });

  // Local reads with the agent's own bearer (read-only routes only).
  const fetchImpl = d.fetchImpl ?? fetch;
  const getLocal = async (p: string, headers: Record<string, string> = {}): Promise<{ status: number; body: unknown }> => {
    const res = await fetchImpl(`http://127.0.0.1:${d.config.port}${p}`, { headers: { Authorization: `Bearer ${d.config.authToken ?? ''}`, ...headers }, signal: AbortSignal.timeout(15_000) });
    let body: unknown = null; try { body = await res.json(); } catch { body = null; /* @silent-fallback-ok — non-JSON answer is an unmeasured read */ }
    return { status: res.status, body };
  };
  const repo = cfg().repo ?? 'JKHeadley/instar';
  // Both files are written by sessions (who opened the proofs, who has a request), never by this server; they never leave the machine.
  const written = (name: string) => (): string | null => { try { return fs.readFileSync(path.join(d.config.stateDir, 'state', 'intent-alignment', name), 'utf8'); } catch { return null; /* @silent-fallback-ok — no file: nothing is closed or held by it */ } };
  const reads = new IntentReads({ getLocal, gh: d.gh, latestRelease: d.latestRelease, repo, devicesOf: d.devicesOf ?? (() => []), documentsIn: d.documentsIn ?? (() => []), documentTitle: d.documentTitle ?? (() => null), checkedProofs: written('checked-proofs.json'), holders: written('holders.json'), timeZone,
    sessionRuns: (name) => d.sessions().some((s) => (s.status === 'running' || s.status === 'starting') && (s.tmuxSession ?? s.name) === name) }, now);

  // Cached snapshots refreshed before each pass (the review's seams are synchronous).
  let projects: ProjectView[] = []; let commitments: { rows: CommitmentView[]; fresh: boolean } = { rows: [], fresh: false };
  let cards = new Map<string, { state: string | null; carrier: string | null; project?: string }>();
  let projectListStatus = { registry: 0, work: 0 };
  let refreshed = false;
  let refreshing: Promise<void> | undefined;
  const refresh = () => refreshing ??= loadSnapshot().finally(() => { refreshing = undefined; });
  async function loadSnapshot() {
    projectListStatus = { registry: 0, work: 0 };
    try {
      const [p, w] = await Promise.all([getLocal('/projects'), getLocal('/work/projects')]);
      const registry = Array.isArray((p.body as { items?: unknown })?.items) ? p.status : 0;
      const work = Array.isArray((w.body as { projects?: unknown })?.projects) ? w.status : 0;
      projects = projectViews(registry === 200 ? p.body : null, work === 200 ? w.body : null, d.isConfined);
      projectListStatus = { registry, work };
    } catch { /* @silent-fallback-ok — keep the previous project list; the watch list reports what it has */ }
    try {
      const c = await getLocal('/commitments?scope=mesh');
      const rows = ((c.body as { commitments?: Array<Record<string, unknown>> })?.commitments ?? []) as unknown as Array<CommitmentView & { viewSource?: string; stalenessMs?: number }>;
      commitments = { rows, fresh: c.status === 200 && !rows.some((r) => r.viewSource === 'replica' && typeof r.stalenessMs === 'number' && r.stalenessMs > COMMITMENT_FRESH_MS) };
    } catch { commitments = { rows: commitments.rows, fresh: false }; }
    const nextCards: typeof cards = new Map();
    for (const r of commitments.rows) if (r.cardId && !nextCards.has(r.cardId)) {
      try {
        const v = await getLocal(`/work-board/cards/${encodeURIComponent(r.cardId)}`);
        const card = (v.body as { card?: Record<string, unknown> })?.card;
        const carrier = card ? ((card.carrier as { session?: string } | undefined)?.session ?? (typeof card.carrierSession === 'string' ? card.carrierSession : null)) : null;
        nextCards.set(r.cardId, { state: card ? String(card.state ?? card.status ?? card.column ?? 'unknown') : null, carrier, ...(typeof card?.projectKey === 'string' ? { project: card.projectKey } : {}) });
      } catch { nextCards.set(r.cardId, { state: null, carrier: null }); }
    }
    cards = nextCards;
    refreshed ||= projectListStatus.registry > 0; // no answer yet: the next timer loads again
  }

  const sessionFor = (conversationKey: string): string | null => {
    const tg = /^telegram:(-?\d+)$/.exec(conversationKey);
    const sl = /^slack:([^:]+)/.exec(conversationKey);
    const live = d.sessions().filter((s) => s.status === 'running' || s.status === 'starting');
    const hit = live.find((s) => (tg && s.telegramTopicId === Number(tg[1])) || (sl && s.slackChannelId === sl[1]) || (s.memoryPlaceInput?.memoryPlaceKey && appConversationKey(s.memoryPlaceInput.memoryPlaceKey) === conversationKey));
    return hit?.tmuxSession ?? hit?.name ?? null;
  };
  let summaryDoc: { id: string; url: string | null } | null = null;
  const lastPass = store.fold(false).passes.find((p) => p.kind === 'full');
  if (lastPass?.summaryDocId) summaryDoc = { id: lastPass.summaryDocId, url: lastPass.summaryUrl };
  const sendHandoff = (s: string, subj: string, body: string, ep: string) =>
    d.sendMessage ? d.sendMessage(s, subj, body, ep) : Promise.resolve(false);
  const review = new IntentReview({
    store, intake, keys, reads, ask, now, repo, enabled, evolution: d.evolution,
    holdsLease: () => (seams ? seams.holdsLease() : true),
    appEventId: (key, id) => d.appStore?.getMessageEvent?.(key, id)?.eventId,
    appMessageId: (key, id) => (d.appStore?.getEvent?.(key, id) as { messageId?: string } | null | undefined)?.messageId,
    commitments: () => commitments,
    projects: () => projects, projectListStatus: () => projectListStatus,
    sessionFor,
    cardCarrier: (id) => cards.get(id)?.carrier ?? null,
    cardProject: (id) => cards.get(id)?.project ?? null,
    cardState: (id) => cards.get(id)?.state ?? null,
    chiefOfStaffSession: () => d.chiefOfStaffSession?.() ?? null,
    chiefOfStaffChat: () => d.chiefOfStaffChat?.() ?? null,
    sendHandoff,
    momentumHandoff: undefined, // Project Momentum typed requests (PR 4132) are not on main yet: "stuck, no handler".
    upsertSummary: async (title, md) => { if (!d.upsertDocument) return null; const r = await d.upsertDocument(summaryDoc?.id ?? null, title, md); if (r) summaryDoc = r; return r; },
    toChiefOfStaff: async (line, subject = 'Focus drift') => { const cos = d.chiefOfStaffSession?.(); if (cos && d.sendMessage) await d.sendMessage(cos, subject, line, `uf-${crypto.createHash('sha256').update(line).digest('hex').slice(0, 16)}`); },
    effort: () => {
      const m = new Map<string, number>();
      for (const s of d.sessions()) { const ck = s.telegramTopicId !== undefined ? `telegram:${s.telegramTopicId}` : null; const p = ck ? projects.find((x) => x.conversationKey === ck) : null; if (p) m.set(p.key, (m.get(p.key) ?? 0) + 1); }
      return m;
    },
    machines: () => seams?.machines?.() ?? [d.machineId],
    mayJudgeOld: budgetForOld,
    passRow: auditWriter(path.join(d.config.stateDir, 'logs', 'intent-alignment.jsonl')),
    messageLink: (ck, nativeId) => {
      const tg = /^telegram:(-?\d+)$/.exec(ck);
      const chat = d.telegram?.getChatId?.() ?? null;
      if (!tg || !chat) return null;
      const m = /^-100(\d{1,15})$/.exec(chat); if (!m) return null;
      const topic = Number(tg[1]);
      return topic === 1 ? `https://t.me/c/${m[1]}/${nativeId}` : `https://t.me/c/${m[1]}/${topic}/${nativeId}`;
    },
    degradation: (reason) => DegradationReporter.getInstance().report({
      feature: 'UserIntentAlignment', primary: 'a daily review re-checks every request the owner made against what is really live',
      fallback: 'the review is paused and probes once a day; the previous summary stays, with a banner', reason,
      impact: 'stuck requests are not routed or summarised until a review succeeds',
    }),
  });
  let stopped = false;
  const ownerDay = (iso: string) => localDate(Date.parse(iso), timeZone());
  const repeats = new RepeatNotices({
    store, intake, now, ask, sessionFor, sendHandoff, dayOf: ownerDay, confined: place => d.isConfined(place),
    active: () => !stopped && enabled() && repeatEnabled() && (!seams || seams.holdsLease()),
    practice: () => cfg().repeatNotice?.dryRun !== false,
    canAfford: () => spentTodayCents() + EST_CENTS.frontier <= budgetCents(),
    owner: r => ({
      session: review.ownerSessionFor(r, r.link.card),
      day: review.holderFor(r)?.day ?? ((due) => due ? ownerDay(due) : null)(r.expectedAt ?? r.dueAt),
    }),
  });
  const catchUp = new IntentCatchUp({
    store, intake, machineId: d.machineId, now,
    mayRescue: () => intake.queue.idle() && budgetForOld(),
    telegramLogPath: () => d.telegramLogPath?.() ?? null,
    slackLogPath: () => d.slack?.getLogPath?.() ?? null,
    appIndexPage: d.appStore?.messageIndexPage ? (b, l) => d.appStore!.messageIndexPage!(b, l) : undefined,
    appEvent: d.appStore?.getEvent ? (k, e) => d.appStore!.getEvent!(k, e) as never : undefined,
  });

  // Chain intake onto the acceptance hooks, previous callback first.
  const unsub: Array<() => void> = [];
  if (d.telegram) {
    const before = d.telegram.onMessageLogged;
    d.telegram.onMessageLogged = ((entry: Row) => {
      if (before) before(entry as never);
      try { const row = fromTelegram(entry as never); if (row) { intake.accept(row); if (!row.fromAgent) triggerFor(row); } } catch { /* @silent-fallback-ok — intake never affects delivery */ }
    }) as never;
  }
  if (d.slack) {
    const before = d.slack.onMessageLogged;
    d.slack.onMessageLogged = ((entry: Row) => {
      if (before) before(entry as never);
      try { const row = fromSlack(entry as never); if (row) intake.accept(row); } catch { /* @silent-fallback-ok — intake never affects delivery */ }
    }) as never;
  }
  if (d.appStore) {
    unsub.push(d.appStore.addAppendListener(((ev: { kind?: string; conversationKey?: string } & Record<string, unknown>, how: { replicated: boolean }) => {
      try {
        if (ev.kind === 'tombstone') d.clearJudgedText?.(); // also for a deletion made on another machine
        if (how.replicated) return; // only events this machine accepted
        if (ev.kind === 'tombstone' && typeof ev.conversationKey === 'string') { forgetConversation(appConversationKey(ev.conversationKey)); return; }
        const row = fromApp(ev as never); if (row) intake.accept(row);
      } catch { /* @silent-fallback-ok — intake never affects delivery */ }
    }) as never));
  }
  // A repeat, check-in or challenge triggers the light pass for that request soon after it is judged.
  function triggerFor(_row: { conversationKey: string }): void { void _row; setTimeout(() => { for (const r of store.fold(false).requests.values()) if (r.sources.some((s) => Date.parse(s.at) > now() - 600_000 && (s.kind === 'more-of' || s.kind === 'check-in' || s.kind === 'challenges-done'))) review.trigger(r.id); }, 60_000).unref?.(); }

  function forgetConversation(conversationKey: string): number {
    const fold = store.fold(false);
    let n = 0;
    for (const r of [...fold.receipts, ...fold.replies]) {
      if (r.conversationKey !== conversationKey) continue;
      keys.revoke(r.sourceKey);
      if (!fold.tombstones.has(r.sourceKey)) store.put({ t: 'tombstone', sourceKey: r.sourceKey, at: new Date(now()).toISOString() });
      n++;
    }
    return n;
  }
  /** Apply replicated revokes: every machine destroys a tombstoned source's key. */
  const applyRevokes = () => { for (const sk of store.fold(true).tombstones) if (!keys.isRevokeSaved(sk)) keys.revoke(sk); };

  const checkRepeats = async () => {
    if (!repeatEnabled() || (seams && !seams.holdsLease())) return;
    // A pending recipient must not fail validation against empty startup caches.
    if (!refreshed) {
      if (refreshing) return;
      await refresh();
    }
    await repeats.tick();
  };
  const timers: NodeJS.Timeout[] = [];
  if (d.timers !== false) {
    timers.push(setInterval(() => { if (!enabled()) return; try { catchUp.step(); applyRevokes(); intake.wakeWaiting(() => budgetForOld(EST_CENTS.frontier)); } catch (e) { console.warn(`[intent] catch-up step failed: ${(e as Error)?.message}`); } void exchange?.flush();
      void checkRepeats().catch(() => console.warn('[intent] repeat check failed')); // @silent-fallback-ok — the next tick tries again; the message itself is already recorded
    }, 30_000));
    timers.push(setInterval(() => { if (!enabled()) return; void refresh().then(() => review.tick()).catch((e) => console.warn(`[intent] review tick failed: ${(e as Error)?.message}`)); }, 10 * 60_000));
    for (const t of timers) t.unref?.();
  }

  const rt: IntentAlignmentRuntime = {
    store, keys, intake, review, repeats, catchUp, exchange, enabled, forgetConversation, spentTodayCents, budgetCents,
    stop: () => { stopped = true; for (const t of timers) clearInterval(t); for (const u of unsub) u(); if (current === rt) current = null; },
    status: () => ({ enabled: enabled(), intake: intake.stats, review: review.stats, store: store.stats, catchUp: catchUp.stats, keys: exchange?.stats ?? null, budgetCents: budgetCents(), spentTodayCents: spentTodayCents(), queued: intake.queue.size() }),
  };
  current = rt;
  return rt;
}

/**
 * Documents carry no creation time on their rows, so the delivery read keeps a first-seen time per document id
 * (`state/intent-alignment/doc-first-seen.json`). Documents present at the first scan count as old (time 0), so a
 * document is "delivered since the request" only when it first appeared after the request was made.
 */
export function documentsSince(stateDir: string, listed: Array<{ id: string; title: string | null }>, conversationKey: string, sinceIso: string, now: () => number = Date.now): Array<{ id: string; title: string; createdAt: string }> {
  const file = path.join(stateDir, 'state', 'intent-alignment', 'doc-first-seen.json');
  let seen: Record<string, number> = {}; let fresh = false;
  try { seen = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, number>; } catch { fresh = true; /* @silent-fallback-ok — first scan: every listed document is treated as old */ }
  let changed = false;
  for (const d of listed) if (!(d.id in seen)) { seen[d.id] = fresh ? 0 : now(); changed = true; }
  if (changed) { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(seen)); fs.renameSync(tmp, file); }
  void conversationKey;
  const since = Date.parse(sinceIso);
  return listed.filter((d) => (seen[d.id] ?? 0) > since).map((d) => ({ id: d.id, title: d.title ?? '(untitled)', createdAt: new Date(seen[d.id]).toISOString() }));
}
