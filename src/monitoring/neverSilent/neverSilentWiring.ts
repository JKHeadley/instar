/**
 * Server wiring for Never-Silent Conversation (docs/specs/never-silent-conversation.md).
 * Turns the server's live objects into the watcher's injected deps, so server.ts only
 * hands over closures and the logic stays unit-testable.
 */
import type { TapAnswer } from '../../messaging/settledCard.js';
import fs from 'node:fs';
import path from 'node:path';
import { NeverSilentStore, type ConversationPlatform } from './NeverSilentStore.js';
import { NeverSilentWatcher, type NeverSilentDeps, parseAskCallback, type LabelledRedrive, type NeverSilentConfig, type NoticeSendOutcome, type NoticeUndelivered, type SessionFacts, type OwnerPushResult } from './NeverSilentWatcher.js';
import type { PushBatch } from './NeverSilentStore.js';
import { ConversationSilenceJudge, type RefereeRoute, type SilenceVerdict } from './ConversationSilenceJudge.js';
import { ENGINE_LOGIN_READERS } from '../../providers/adapters/engineSessionHooks.js';
import type { IntelligenceFramework } from '../../core/intelligenceProviderFactory.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../../core/frameworkFacts.js';
import { classifyLoginExpired } from '../../core/LoginExpiredSignature.js';
import { isSystemOrProxyMessage } from '../../messaging/shared/isSystemOrProxyMessage.js';
import { opensAsReceipt } from '../PresenceProxy.js';
import type { IntelligenceProvider } from '../../core/types.js';

export const NEVER_SILENT_SYSTEM_PRINCIPAL = 'system:never-silent';
/**
 * The move back restores the operator's engine choice under this system label (never in the
 * operator's name — that would count as a fresh operator write and clear parked profiles and
 * breaker counts). A conversation carrying it is still treated as pinned.
 */
export const NEVER_SILENT_RESTORED_PIN_PREFIX = 'system:never-silent:restored-pin:';

/**
 * The settings of an agent (`monitoring.neverSilent`), read live. Missing means: telling is on for every agent, only an
 * explicit false switches it off; the two actions that change anything stay off until the agent's owner sets them.
 */
export function neverSilentConfig(raw: Record<string, unknown> | undefined): NeverSilentConfig {
  const c = raw ?? {};
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d);
  return {
    enabled: c.enabled !== false,
    judge: c.judge !== false,
    actions: c.actions === true,
    // Switch record: SEC-183 (an agent-signed waiting message re-driven by an engine move lost its
    // "written by agent" label) is fixed: the obligation keeps the ingress label and the re-drive
    // frames through path G. It no longer blocks turning this on, but waiting messages saved before
    // the SEC-183 upgrade carry no label: let them close (or clear them) before switching it on.
    frameworkFallback: c.frameworkFallback === true,
    confidenceFloor: typeof c.confidenceFloor === 'number' ? c.confidenceFloor : 0.8,
    noticeAfterMs: num(c.noticeAfterSeconds, 120) * 1000,
  };
}

export interface PoolAccountLike {
  id: string;
  framework: string;
  configHome: string;
  status: string;
  statusCause?: string | null;
}

export interface NeverSilentWiringInput {
  reserveWaitingLine?: NeverSilentDeps['reserveWaitingLine'];
  stateDir: string;
  logsDir: string;
  config: () => NeverSilentConfig;
  // sessions
  sessionForTelegramTopic: (topicId: number) => string | null;
  sessionForSlackChannel: (channelId: string) => string | null;
  sessionFacts: (tmuxSession: string) => Omit<SessionFacts, 'tmuxSession'> | null;
  /** The machine this conversation's waiting message is held for in the inbound queue, or null. */
  awaitingMachineFor?: (platform: ConversationPlatform, key: string) => string | null;
  isProtected: (tmuxSession: string) => boolean;
  capturePane: (tmuxSession: string) => string | null;
  // pool
  poolAccounts: () => PoolAccountLike[];
  /** The operator's placement exclusion gate: a listed account is never chosen as the referee. */
  placementExcluded?: (accountId: string) => boolean;
  loginCheck: (accountId: string) => string | null;
  observeLoginExpired: (configHome: string, tmuxSession: string) => Promise<string | void | { reason: string; probe?: 'ok' | 'refused' | 'pending' | 'inconclusive' }>;
  /** Spec stale-process-login-expired: is an in-place refresh in progress or still possible for this session? */
  inPlaceRefreshPossible?: (tmuxSession: string, accountId: string | null) => boolean;
  repairStarted: (accountId: string | null) => boolean;
  swap: (session: SessionFacts) => Promise<{ swapped: boolean; reason?: string }>;
  // topic profile (Telegram topics only)
  profileFor: (topicId: number) => { framework?: string | null; updatedBy?: string } | null;
  writeFramework: (topicId: number, framework: string | null, updatedBy: string) => Promise<boolean>;
  /** `labelled` (SEC-183): frame the waiting messages as agent-written; `text` is the unlabelled form. */
  respawnTopic: (topicId: number, tmuxSession: string | null, text: string, labelled?: LabelledRedrive) => Promise<boolean>;
  // judge
  readJevKey: () => string | null;
  /** A referee provider for an engine (built once per engine by the caller), or null when that engine has none. */
  refereeFor: (framework: string) => IntelligenceProvider | null;
  /**
   * D113: the engines the agent explicitly enabled (config.enabledFrameworks). The
   * cross-engine mover only offers these, never antigravity-cli (a move target needs a
   * per-topic pin agy cannot take over mid-conversation) and never an engine the owner did
   * not enable (so an agy-only agent never moves to Claude). Absent = no enabled list known.
   */
  enabledFrameworks?: () => readonly string[] | null | undefined;
  // notices
  sendTelegramNotice: (topicId: number, text: string, inboundMessageId: string, button?: { text: string; data: string }, sendId?: string) => Promise<string | null | NoticeUndelivered>;
  /** What became of one Telegram try, from its send record. */
  telegramNoticeOutcome?: (topicId: number, sendId: string) => Promise<NoticeSendOutcome>;
  sendSlackNotice: (channelId: string, text: string) => Promise<string | null | NoticeUndelivered>;
  /** Shared feature-evidence log (the maturation ladder reads it). `subject` = the notice key for outcome rows. */
  evidence?: (kind: 'fired' | 'held' | 'error', reason: string, context: Record<string, unknown>, subject?: string) => void;
  /** Another machine has provably taken the conversation (never-silent-notice-delivery §2.3). */
  handedOff?: (platform: ConversationPlatform, key: string) => boolean;
  /** Second route: one push to the owner's phones (late-bound; `push-not-ready` until the service exists). */
  notifyOwner?: (batch: PushBatch) => Promise<OwnerPushResult>;
  pushReadiness?: () => boolean;
  reportDegradation?: (what: string, detail: string) => void;
  now?: () => number;
}

export interface NeverSilentWiring {
  store: NeverSilentStore;
  watcher: NeverSilentWatcher;
  /** Feed one logged conversation row. */
  observeLogged: (platform: ConversationPlatform, key: string, row: { messageId: string; text: string; fromUser: boolean; provenance?: string; senderName?: string }) => void;
  /** SEC-183: the ingress point that owns the signed label reports an agent-signed inbound message. */
  observeSigned: (platform: ConversationPlatform, key: string, messageId: string, signedByAgent: string) => void;
  handleTelegramTap: (tap: { data: string; fromIsOwner: boolean }) => Promise<TapAnswer>;
  /** A reader-visible send on this platform succeeded (egress hook). */
  onPlatformSendOk: (platform: ConversationPlatform) => void;
  /** Asks the same judge about one silent session, with what was measured beside the screen. Null = not asked. */
  judgeSession: (tmuxSession: string, acceptedAt: number, pane: string, measured: string[]) => Promise<SilenceVerdict | null>;
  start: (intervalMs?: number) => void;
  stop: () => void;
}

const isHealthy = (a: PoolAccountLike, loginCheck: string | null): boolean =>
  a.status === 'active' && loginCheck !== 'signed-out';

/** D113: the cross-engine mover's candidates: enabled engines only, never antigravity-cli. */
export function agyMoverCandidates(engines: readonly string[], enabled: readonly string[] | null): string[] {
  return engines.filter((fw) => fw !== ANTIGRAVITY_CLI_FRAMEWORK && (enabled === null || enabled.includes(fw)));
}

export function buildNeverSilent(input: NeverSilentWiringInput): NeverSilentWiring {
  const now = input.now ?? (() => Date.now());
  const store = new NeverSilentStore(input.stateDir, now);
  const logPath = path.join(input.logsDir, 'never-silent.jsonl');
  const signedIn = (fw?: string, exclude?: string | null) => input.poolAccounts()
    .filter((a) => (!fw || a.framework === fw) && a.id !== exclude && isHealthy(a, input.loginCheck(a.id)));
  // Choices (the referee account, swap vs engine move, the fallback engine) skip accounts the
  // placement exclusion record lists; the healthy-by-engine fact handed to the judge does not.
  const healthy = (fw?: string, exclude?: string | null) => signedIn(fw, exclude).filter((a) => !input.placementExcluded?.(a.id));

  /** Engines with at least one signed-in account, most accounts first (engine-neutral: read from the pool). */
  const healthyEngines = (): string[] => {
    const n = new Map<string, number>();
    for (const a of healthy()) n.set(a.framework, (n.get(a.framework) ?? 0) + 1);
    return [...n.entries()].sort((x, y) => y[1] - x[1]).map(([fw]) => fw);
  };

  const pickReferee = (stuck: { framework: string | null; accountId: string | null }, failed?: RefereeRoute): RefereeRoute | null => {
    // Never the stuck framework+account. A different engine first (§3.2 rung 2), then a different
    // signed-in account on the same engine (rung 3).
    const engines = healthyEngines();
    const didFail = (fw: string) => failed?.name.startsWith(`${fw}:`) === true;
    const ordered = [...engines.filter((fw) => fw !== stuck.framework), ...engines.filter((fw) => fw === stuck.framework)]
      .sort((a, b) => Number(didFail(a)) - Number(didFail(b))); // an engine that just gave no answer comes last
    for (const fw of ordered) {
      // The session's own account is not known: no account on its engine is provably another one.
      if (fw === stuck.framework && stuck.accountId === null) continue;
      const provider = input.refereeFor(fw);
      if (!provider) continue;
      const acct = healthy(fw, fw === stuck.framework ? stuck.accountId : null).find((a) => `${fw}:${a.id}` !== failed?.name);
      if (acct) return { name: `${fw}:${acct.id}`, provider, accountOverride: { accountId: acct.id, configHome: acct.configHome } };
    }
    return null;
  };

  const judge = new ConversationSilenceJudge({ readJevKey: input.readJevKey, pickReferee });

  const resolve = (platform: ConversationPlatform, key: string): SessionFacts | null => {
    const tmux = platform === 'telegram' ? input.sessionForTelegramTopic(Number(key)) : input.sessionForSlackChannel(key);
    if (!tmux) return null;
    const f = input.sessionFacts(tmux);
    return f ? { tmuxSession: tmux, ...f } : null;
  };

  /** What the judge is told beside the screen. */
  const facts: Pick<NeverSilentDeps, 'authStatus' | 'accountFacts' | 'healthyByFramework' | 'hints'> = {
    authStatus: async (framework, configHome) => {
      const reader = framework ? ENGINE_LOGIN_READERS[framework as IntelligenceFramework] : undefined;
      if (!reader || !configHome) return null;
      return reader(configHome);
    },
    accountFacts: (id) => {
      if (!id) return null;
      const a = input.poolAccounts().find((x) => x.id === id);
      return a ? { id, status: a.status, loginCheck: input.loginCheck(id), statusCause: a.statusCause ?? null } : { id, status: null, loginCheck: null };
    },
    healthyByFramework: () => {
      const out: Record<string, number> = {};
      for (const a of signedIn()) out[a.framework] = (out[a.framework] ?? 0) + 1;
      return out;
    },
    hints: (pane) => {
      const out: string[] = [];
      try {
        const m = classifyLoginExpired(pane);
        if (m.loginExpired) out.push(`an older login-expired wording check matched: "${(m.matchedLine ?? '').slice(0, 80)}"`);
      } catch { /* @silent-fallback-ok — a hint only; the judge decides */ }
      return out;
    },
  };

  const watcher = new NeverSilentWatcher({
    store,
    config: input.config,
    reserveWaitingLine: input.reserveWaitingLine,
    judge,
    resolveSession: resolve,
    ...(input.awaitingMachineFor ? { awaitingMachine: input.awaitingMachineFor } : {}),
    capturePane: input.capturePane,
    ...facts,
    sameEngineHealthy: (fw, exclude) => !!fw && healthy(fw, exclude).length > 0,
    fallbackEngine: (platform, stuck, tried) => {
      if (platform !== 'telegram') return null; // engine moves are keyed on Telegram topics
      return agyMoverCandidates(healthyEngines(), input.enabledFrameworks?.() ?? null)
        .find((fw) => fw !== stuck && !tried.includes(fw)) ?? null;
    },
    isProtected: input.isProtected,
    isPinned: (platform, key) => {
      if (platform !== 'telegram') return false; // no engine move outside Telegram topics: fallbackEngine is null there, so it is a plain tell
      const p = input.profileFor(Number(key));
      const by = p?.updatedBy ?? '';
      return !!p?.framework && (!by.startsWith('system:') || by.startsWith(NEVER_SILENT_RESTORED_PIN_PREFIX));
    },
    observeLoginExpired: input.observeLoginExpired,
    ...(input.inPlaceRefreshPossible ? { inPlaceRefreshPossible: input.inPlaceRefreshPossible } : {}),
    swap: input.swap,
    applyFallback: async (platform, key, target, by, text, labelled) => {
      if (platform !== 'telegram') return { ok: false, from: null, fromUpdatedBy: null, reason: 'engine moves need a Telegram topic' };
      const topicId = Number(key);
      const tmux = input.sessionForTelegramTopic(topicId);
      const before = input.profileFor(topicId);
      const from = before?.framework ?? null;
      // Record who chose the engine; a restored pin keeps its original chooser in the label.
      const rawBy = before?.updatedBy ?? null;
      const fromUpdatedBy = before?.framework && rawBy
        ? (rawBy.startsWith(NEVER_SILENT_RESTORED_PIN_PREFIX) ? rawBy.slice(NEVER_SILENT_RESTORED_PIN_PREFIX.length) : rawBy)
        : null;
      // Nothing to restart ⇒ write nothing (a profile written with no restart would be a silent half-move).
      if (!tmux) return { ok: false, from, fromUpdatedBy, reason: 'no session to restart' };
      const wrote = await input.writeFramework(topicId, target, by === 'tap' ? `${NEVER_SILENT_SYSTEM_PRINCIPAL}:tap` : NEVER_SILENT_SYSTEM_PRINCIPAL);
      if (!wrote) return { ok: false, from, fromUpdatedBy, reason: 'profile write refused' };
      let respawned = false;
      try { respawned = await (labelled ? input.respawnTopic(topicId, tmux, text, labelled) : input.respawnTopic(topicId, tmux, text)); } catch { respawned = false; }
      if (!respawned) {
        // Undo the write so the conversation is exactly as it was (including who chose its engine).
        await input.writeFramework(topicId, from, rawBy ?? `${NEVER_SILENT_SYSTEM_PRINCIPAL}:rollback`).catch(() => false);
        return { ok: false, from, fromUpdatedBy, reason: 'restart failed; move undone' };
      }
      return { ok: true, from, fromUpdatedBy };
    },
    restoreFallback: async (platform, key, from, fromUpdatedBy) => {
      if (platform !== 'telegram') return false;
      const topicId = Number(key);
      const p = input.profileFor(topicId);
      // Only undo our own move: an operator change since then wins.
      if (!(p?.updatedBy ?? '').startsWith(NEVER_SILENT_SYSTEM_PRINCIPAL)) return true;
      // Put back what was there. An operator pin comes back under the restored-pin label (still a
      // pin for isPinned), never in the operator's own name.
      return input.writeFramework(topicId, from, from && fromUpdatedBy ? `${NEVER_SILENT_RESTORED_PIN_PREFIX}${fromUpdatedBy}` : `${NEVER_SILENT_SYSTEM_PRINCIPAL}:restore`);
    },
    noticeOutcome: async (platform, key, sendId) => platform === 'telegram' && input.telegramNoticeOutcome ? input.telegramNoticeOutcome(Number(key), sendId) : null,
    sendNotice: async (platform, key, text, button, sendId) => {
      if (platform === 'telegram') {
        // The newest open obligation that has an id: the never-silent floor needs a non-empty one (§2.5).
        const newest = store.openFor(platform, key).filter((o) => o.inboundMessageId).at(-1)?.inboundMessageId ?? '';
        return input.sendTelegramNotice(Number(key), text, newest, button, sendId);
      }
      return input.sendSlackNotice(key, text);
    },
    repairStarted: input.repairStarted,
    // Moving back needs PROOF the login works (a passing sign-in check), never "not known to be broken":
    // during the Inspec incident the dead account read active/unavailable the whole time.
    accountHealthy: (id) => {
      const a = input.poolAccounts().find((x) => x.id === id);
      return !!a && a.status === 'active' && input.loginCheck(id) === 'ok';
    },
    ...(input.handedOff ? { handedOff: input.handedOff } : {}),
    ...(input.notifyOwner ? { notifyOwner: input.notifyOwner } : {}),
    ...(input.pushReadiness ? { pushReadiness: input.pushReadiness } : {}),
    ...(input.reportDegradation ? { reportDegradation: input.reportDegradation } : {}),
    // One evidence row per notice, keyed by its notice key (never-silent-notice-delivery §2.4).
    recordOutcome: (row) => { input.evidence?.(row.kind, row.reason, row.context, row.subject); },
    log: (event) => {
      try {
        // Notice sends and failures are measured once per notice through recordOutcome, not per attempt.
        const kind = event.event === 'fallback-applied' ? 'fired'
          : event.event === 'handle-failed' || event.event === 'sweep-failed' ? 'error' : null;
        if (kind) input.evidence?.(kind, String(event.event), { ...event });
      } catch { /* @silent-fallback-ok — evidence is a measurement, never a gate */ }
      try {
        fs.mkdirSync(path.dirname(logPath), { recursive: true });
        fs.appendFileSync(logPath, JSON.stringify(event) + '\n');
      } catch { /* @silent-fallback-ok — the incidents route still shows the state */ }
    },
    now,
  });

  let timer: ReturnType<typeof setInterval> | null = null;
  let running = false, telling = false;
  return {
    store,
    watcher,
    observeLogged: (platform, key, row) => {
      if (row.fromUser) {
        watcher.onInbound(platform, key, row.messageId, row.text, row.senderName);
        return;
      }
      const text = (row.text ?? '').trim();
      if (text.startsWith('🔭')) { watcher.onStandby(platform, key); return; }
      if (row.provenance === 'automation') return; // Instar's own notices never answer
      // Any real agent message answers. One that only confirms or announces keeps the conversation under watch (§3.1).
      if (isSystemOrProxyMessage(text)) return;
      watcher.onReply(platform, key, opensAsReceipt(text));
    },
    observeSigned: (platform, key, messageId, signedByAgent) => watcher.onSignedInbound(platform, key, messageId, signedByAgent),
    onPlatformSendOk: (platform) => watcher.onPlatformSendOk(platform),
    handleTelegramTap: async (tap) => {
      const nonce = parseAskCallback(tap.data);
      if (!nonce) return 'That button is no longer active.';
      return watcher.handleAskTap(nonce, tap.fromIsOwner);
    },
    judgeSession: async (tmuxSession, acceptedAt, pane, measured) => {
      const s = input.config().judge ? input.sessionFacts(tmuxSession) : null;
      if (!s?.alive) return null;
      return judge.judge({
        framework: s.framework, authStatus: await facts.authStatus(s.framework, s.configHome), account: facts.accountFacts(s.accountId),
        healthyByFramework: facts.healthyByFramework(), pane, hints: [...facts.hints(pane), ...measured],
        timing: { acceptedAt, now: now(), sessionAlive: true, startedFirstTurn: null },
      });
    },
    start: (intervalMs = 15_000) => {
      if (timer) return;
      const run = () => {
        // Its own guard: a sweep that waits for a judge or a send does not hold up the five-minute check.
        if (!telling) { telling = true; void watcher.waitingPass().catch(() => undefined).finally(() => { telling = false; }); } // @silent-fallback-ok — the pass logs each conversation's error itself, and the next look tries again
        if (running) return;
        running = true;
        watcher.tick().finally(() => { running = false; });
      };
      setTimeout(run, 5_000).unref?.();
      timer = setInterval(run, intervalMs);
      timer.unref?.();
    },
    stop: () => { if (timer) clearInterval(timer); timer = null; },
  };
}
