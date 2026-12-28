/**
 * The owner's standing instruction to move working conversations off Codex when its allowance runs out, without asking
 * each time. The generic profile write refuses a Telegram conversation without a verified operator, and a worker's
 * conversation never gets one: nobody but the agent writes there. This decides whether that instruction carries one write.
 *
 * It is narrow on purpose. The setting only says WHERE the instruction stands and WHICH conversations are workers; what
 * counts as the instruction is fixed here by the fingerprint of its whole text. Everything is read anew at each write, and
 * whatever is missing, unknown or unreadable is a no.
 *
 * The same list carries a second, smaller thing: model, thinking mode and effort of a worker conversation, on the engine it
 * has. Nobody is there who could be asked, and an agent chose these settings, so this needs no instruction and no quota.
 *
 * The third thing is two exact changes of model that the owner ordered for every conversation (ORDERED_MODELS). It needs no
 * list, but the proof of that order, and a choice that is older than it. It opens nothing further: see ORDERED_MODEL_MARK.
 *
 * Its limit: the log is this machine's. A person's message that only another, unavailable machine saw can be missed; what
 * stands against that is the list of commissioned workers, not a question to the other machines.
 */
import { createHash } from 'node:crypto';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';
import { KNOWN_CODEX_MODEL_IDS } from './ModelTierEscalation.js';
import type { QuotaAwareScheduler } from './QuotaAwareScheduler.js';
import type { SessionManager } from './SessionManager.js';
import { isLocallyExecutable, type SubscriptionAccount } from './SubscriptionPool.js';
import type { TopicProfileResolver } from './TopicProfileResolver.js';
import type { TopicProfileStore } from './TopicProfileStore.js';
import { isOperatorsOwnRow, type LogRowLike } from './topicCreationProvenance.js';
import type { TeamConfinement } from '../users/TeamConfinement.js';
import type { TopicOperatorStore } from '../users/TopicOperatorStore.js';
import { assessAccount, classifyLaunchModel } from './windowAwareChoice.js';

/** sha256 of the accepted instruction, spaces at both ends removed. */
const INSTRUCTION_SHA256 = '6f83451917e64d38563dfce849ae3987ec3592745405ab171b2845c329fdbe52';
/**
 * The engine picked when the conversation was created. The owner can pick there too, so this alone says nothing: it counts
 * only for the worker conversations the rule names, whose setup is known to have picked Codex.
 */
const SET_AT_CREATION = 'system:dashboard-create';
export const STANDING_RULE_PRINCIPAL = 'standing-rule';
/** The mark of a changed setting. The engine under it is still the one from the creation. */
const WORKER_SETTING = `${STANDING_RULE_PRINCIPAL}:worker`;
const SETTINGS = ['model', 'thinkingMode', 'effort'];

/** The mark of an ordered change of model. It is not a mark of the standing rule on purpose: who chose the engine and the other
 *  settings stays unknown, so this change must not open them. */
export const ORDERED_MODEL_MARK = 'ordered-model';
/** The newest stable GPT 6 Sol after 6.1 that this version knows to run. Another major version is another decision. */
const newestSol = (): string | undefined => KNOWN_CODEX_MODEL_IDS
  .flatMap((id) => { const v = /^gpt-6\.(\d+)-sol$/.exec(id); return v && Number(v[1]) > 1 ? [{ id, n: Number(v[1]) }] : []; })
  .sort((a, b) => b.n - a.n)[0]?.id;
/**
 * From which model, on its engine, to which one; and the fingerprint of the whole text that ordered it. `from` = whose choice
 * the order replaces. The general token proves nobody. The first order names every session on that model, so it need not; the
 * second does not say that, so a token there may stand for the owner's own pick and stays.
 */
const ORDERED_MODELS: Record<string, { framework: string; to: () => string | undefined; from: string[]; sha256: string }> = {
  'gpt-6.1-sol': { framework: CODEX_CLI_FRAMEWORK, to: newestSol, from: ['api-token', SET_AT_CREATION], sha256: '2e3bfa4d2203dceadb5c3fc950cfd3c9e1b19a8d40417c7ef89dfa4d02d4c105' },
  'claude-fable-5-2': { framework: CLAUDE_CODE_FRAMEWORK, to: () => 'claude-opus-5-6', from: [SET_AT_CREATION], sha256: '5928ee0dcd732322c4a507d32f6d3f4ab5e7b6b8c2ed0c3e858a0079a658c5e0' },
};

/** `topicProfiles.standingEngineRule`. Absent = the rule does not exist. */
export interface StandingEngineRule { topicId: number; messageId: number; workerTopics: number[] }

/** One read through the whole message log. */
export interface StandingRuleLog {
  instruction: LogRowLike | null;
  /** Rows of the conversation, and how many of them are not the agent's own. */
  rows: number;
  others: number;
  /** Something older than the conversation stands before its first row, or without a row at the start of the log: its beginning was not trimmed away. No more than that. */
  reachesBack: boolean;
}

export interface StandingEngineRuleDeps {
  rule: () => unknown;
  /** `topicProfiles.orderedModels`: where each order stands, by the model it moves away from. */
  orderedModels: () => unknown;
  ownerUid: () => string | null;
  verifiedOperatorUid: (topicId: number) => string | null;
  /** The raw binding of a conversation, verified or not. */
  hasBinding: (topicId: number) => boolean;
  /** true = a team member's, null = unknown. */
  confined: (topicId: number) => boolean | null;
  /** Listed in `sessions.standingSessions`, with a session of this server running for it. */
  runsStandingSession: (topicId: number) => boolean;
  engine: (topicId: number) => { framework: string; setBy: string | null };
  /** Changes with every write to the profile; waiting = a pin is parked, or a change is recorded and not applied. */
  profile: (topicId: number) => { revision: string; waiting: boolean; model: string | null; chosenAt: string | null };
  /** There are usable Codex accounts, and a current reading shows every one of them at its limit. */
  codexFull: () => boolean;
  /** The Claude account the server would choose has room by a current reading, also for this model. */
  claudeHasRoom: (model: string | null) => boolean;
  readLog: (topicId: number, instruction: { topicId: number; messageId: number }) => Promise<StandingRuleLog>;
  /** Raised with every message logged in a conversation. */
  logVersion: (topicId: number) => number;
}

export type StandingRuleVerdict = { ok: true; authorizedBy: string; /** Asked once more under the conversation's write lock. */ stillHolds: () => boolean } | { ok: false; reason: string };

function parseRule(raw: unknown): StandingEngineRule | null {
  const r = raw as Partial<StandingEngineRule> | null | undefined;
  const id = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) > 0;
  return r && id(r.topicId) && id(r.messageId) && Array.isArray(r.workerTopics) && r.workerTopics.every(id) ? r as StandingEngineRule : null;
}

/** Is this one of our own working conversations, by everything except its log? */
function foreign(topicId: number, rule: StandingEngineRule, deps: StandingEngineRuleDeps): string | null {
  return rule.workerTopics.includes(topicId) ? notOurs(topicId, deps) : 'not-a-worker-conversation';
}

function notOurs(topicId: number, deps: StandingEngineRuleDeps): string | null {
  if (deps.hasBinding(topicId) || deps.confined(topicId) !== false) return 'someone-elses-or-unknown';
  return deps.runsStandingSession(topicId) ? null : 'no-standing-session';
}

/** The same question for a setting on the engine the conversation has. */
function settingObjection(topicId: number, rule: StandingEngineRule, deps: StandingEngineRuleDeps): string | null {
  const { framework, setBy } = deps.engine(topicId);
  if (framework !== CLAUDE_CODE_FRAMEWORK && framework !== CODEX_CLI_FRAMEWORK) return 'not-on-a-covered-engine';
  // The general token proves nobody: the owner's dashboard writes with it too.
  if (setBy !== SET_AT_CREATION && !setBy?.startsWith(`${STANDING_RULE_PRINCIPAL}:`)) return 'settings-were-chosen-or-unknown';
  if (deps.profile(topicId).waiting) return 'another-setting-is-waiting';
  return foreign(topicId, rule, deps);
}

/** Everything that can be read at once, without the log. Null = nothing stands against the move. */
function objection(topicId: number, rule: StandingEngineRule, model: string | null, deps: StandingEngineRuleDeps): string | null {
  const engine = deps.engine(topicId);
  if (engine.framework !== CODEX_CLI_FRAMEWORK) return 'not-on-codex';
  // Any later choice stays, a taken back move too, and so does an engine whose source is unknown.
  if (engine.setBy !== SET_AT_CREATION && engine.setBy !== WORKER_SETTING) return 'engine-was-chosen-or-unknown';
  if (!deps.codexFull()) return 'codex-not-measured-full';
  if (!deps.claudeHasRoom(model)) return 'no-measured-room-at-the-destination';
  const other = foreign(topicId, rule, deps);
  if (other) return other;
  return outsideTheOwners(rule.topicId, deps);
}

function outsideTheOwners(topicId: number, deps: StandingEngineRuleDeps): string | null {
  const owner = deps.ownerUid();
  return owner && deps.verifiedOperatorUid(topicId) === owner && deps.confined(topicId) === false ? null : 'instruction-not-in-the-owners-conversation';
}

/** Is the row that was found the owner's own, and word for word the accepted instruction? */
function unproven(row: LogRowLike | null, sha256: string, deps: StandingEngineRuleDeps): string | null {
  if (!row || !isOperatorsOwnRow(row, deps.ownerUid() ?? '')) return 'instruction-not-found';
  return createHash('sha256').update(String(row.text ?? '').trim()).digest('hex') === sha256 ? null : 'not-that-instruction';
}

export async function standingEngineRuleAllows(topicKey: string, patch: Record<string, unknown>, deps: StandingEngineRuleDeps): Promise<StandingRuleVerdict> {
  const no = (reason: string): StandingRuleVerdict => ({ ok: false, reason });
  try {
    const raw = deps.rule();
    if (raw === undefined || raw === null) return no('no-standing-rule');
    const rule = parseRule(raw);
    if (!rule) return no('rule-unreadable');
    const setting = Object.keys(patch).length > 0 && Object.entries(patch).every(([k, v]) => SETTINGS.includes(k) && typeof v === 'string' && v !== '');
    if (!setting && (patch.framework !== CLAUDE_CODE_FRAMEWORK || Object.keys(patch).some((k) => k !== 'framework' && k !== 'model'))) return no('not-a-move-off-codex');
    const topicId = Number(topicKey);
    const model = typeof patch.model === 'string' ? patch.model : null;
    const objects = (r: StandingEngineRule) => (setting ? settingObjection(topicId, r, deps) : objection(topicId, r, model, deps));
    const against = objects(rule);
    if (against) return no(against);

    const read = JSON.stringify(rule);
    // Taken before the read, so a message that arrives during it or after it is noticed.
    const versions = () => (setting ? `${deps.logVersion(topicId)}:${deps.profile(topicId).revision}` : `${deps.logVersion(topicId)}:${deps.logVersion(rule.topicId)}`);
    const before = versions();
    const log = await deps.readLog(topicId, rule);
    if (!setting) {
      const missing = unproven(log.instruction, INSTRUCTION_SHA256, deps);
      if (missing) return no(missing);
    }
    // A worker may never have posted a line, so a setting does not ask for one.
    if (!log.reachesBack || (log.rows === 0 && !setting)) return no('log-incomplete');
    if (log.others > 0) return no('a-person-wrote-there');
    return {
      ok: true,
      authorizedBy: setting ? WORKER_SETTING : `${STANDING_RULE_PRINCIPAL}:${rule.topicId}:${rule.messageId}`,
      // The read and the wait for the lock take time. A message, a choice, an operator or a changed setting that arrived meanwhile wins;
      // the next attempt reads the log anew.
      stillHolds: () => {
        const now = parseRule(deps.rule());
        return now !== null && JSON.stringify(now) === read && versions() === before && objects(now) === null;
      },
    };
  } catch (err) {
    // @silent-fallback-ok: not silent. The refusal is audited with this reason by the write surface.
    return no(`unreadable: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** May an agent make the one change of model the owner ordered for every conversation? Everything else about it stays as it is. */
export async function orderedModelAllows(topicKey: string, patch: Record<string, unknown>, deps: StandingEngineRuleDeps): Promise<StandingRuleVerdict> {
  const no = (reason: string): StandingRuleVerdict => ({ ok: false, reason });
  try {
    const topicId = Number(topicKey);
    const from = deps.profile(topicId).model ?? '';
    const order = Object.hasOwn(ORDERED_MODELS, from) ? ORDERED_MODELS[from]! : null;
    if (!order || typeof patch.model !== 'string' || patch.model !== order.to() || Object.keys(patch).length !== 1) return no('not-an-ordered-model');
    const place = () => (deps.orderedModels() as Record<string, unknown> | undefined)?.[from];
    if (place() === undefined) return no('not-an-ordered-model');
    const at = parseRule({ ...(place() as object), workerTopics: [] });
    if (!at) return no('order-unreadable');
    const objects = (): string | null => {
      const { framework, setBy } = deps.engine(topicId);
      if (framework !== order.framework) return 'not-on-that-engine';
      if (!setBy || !order.from.includes(setBy)) return 'settings-were-chosen-or-unknown';
      if (deps.profile(topicId).waiting) return 'another-setting-is-waiting';
      return notOurs(topicId, deps) ?? outsideTheOwners(at.topicId, deps);
    };
    const against = objects();
    if (against) return no(against);

    const read = JSON.stringify(place());
    const versions = () => `${deps.logVersion(topicId)}:${deps.logVersion(at.topicId)}:${deps.profile(topicId).revision}`;
    const before = versions();
    const chosenAt = Date.parse(deps.profile(topicId).chosenAt ?? '');
    const log = await deps.readLog(topicId, at);
    const missing = unproven(log.instruction, order.sha256, deps);
    if (missing) return no(missing);
    if (!(chosenAt < Date.parse(log.instruction!.timestamp))) return no('chosen-after-the-order');
    if (!log.reachesBack) return no('log-incomplete');
    if (log.others > 0) return no('a-person-wrote-there');
    return { ok: true, authorizedBy: `${ORDERED_MODEL_MARK}:${at.topicId}:${at.messageId}`, stillHolds: () => JSON.stringify(place()) === read && versions() === before && objects() === null };
  } catch (err) {
    // @silent-fallback-ok — not silent: the refusal carries the reason, and the write stays refused as without an order.
    return no(`unreadable: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** The parts of the running server the rule reads. */
export interface StandingEngineRuleParts {
  rule: () => unknown;
  orderedModels: () => unknown;
  telegram: () => {
    getOwnerUserId(): number | null | undefined;
    getSessionForTopic(topicId: number): string | null;
    getTopicContentVersion(topicId: number): number;
    readForStandingRule(topicId: number, wanted: { topicId: number; messageId: number }): Promise<StandingRuleLog>;
  } | null;
  operators: () => Pick<TopicOperatorStore, 'getOperator' | 'getBinding'> | null;
  confinement: () => Pick<TeamConfinement, 'isConfined'>;
  sessions: Pick<SessionManager, 'getStandingSessions' | 'isSessionAlive'>;
  profiles: Pick<TopicProfileStore, 'resolve' | 'get'>;
  resolver: Pick<TopicProfileResolver, 'resolve'>;
  accounts: () => SubscriptionAccount[];
  scheduler: () => Pick<QuotaAwareScheduler, 'placeNewSession' | 'isPlacementExcluded'> | null;
  /** The use, in percent, from which the server's account choice passes an account over. */
  fullAtPct: () => number | undefined;
}

export function bindStandingEngineRule(p: StandingEngineRuleParts): (topicKey: string, patch: Record<string, unknown>) => Promise<StandingRuleVerdict> {
  const assess = (a: SubscriptionAccount, model: string | null) => assessAccount(a, { nowMs: Date.now(), softThresholdPct: p.fullAtPct(), fableBinding: classifyLaunchModel(model) === 'fable' });
  const deps: StandingEngineRuleDeps = {
    rule: p.rule,
    orderedModels: p.orderedModels,
    ownerUid: () => { const o = p.telegram()?.getOwnerUserId(); return typeof o === 'number' && o > 0 ? String(o) : null; },
    verifiedOperatorUid: (t) => p.operators()?.getOperator(t)?.uid ?? null,
    hasBinding: (t) => { const store = p.operators(); return !store || !!store.getBinding(t); },
    confined: (t) => p.confinement().isConfined(`telegram:${t}`),
    runsStandingSession: (t) => {
      const session = p.telegram()?.getSessionForTopic(t);
      return !!session && p.sessions.getStandingSessions().includes(`topic:${t}`) && p.sessions.isSessionAlive(session);
    },
    engine: (t) => ({ framework: p.resolver.resolve(String(t)).framework, setBy: p.profiles.resolve(t)?.updatedBy ?? null }),
    profile: (t) => { const e = p.profiles.get(t); return { revision: JSON.stringify(e), waiting: !!e?.parked || !!e?.intendedProfile, model: e?.current?.model ?? null, chosenAt: e?.current?.updatedAt ?? null }; },
    codexFull: () => {
      // That the choice finds none proves nothing alone: accounts that are switched off or excluded also end in none.
      // One marked rate-limited counts, but by its reading like the others.
      const scheduler = p.scheduler();
      const usable = scheduler ? p.accounts().filter((a) => a.framework === CODEX_CLI_FRAMEWORK && isLocallyExecutable(a.status === 'rate-limited' ? { ...a, status: 'active' } : a) && !scheduler.isPlacementExcluded(a.id)) : [];
      return usable.length > 0 && usable.every((a) => !assess(a, null).eligible) && scheduler!.placeNewSession(Date.now(), CODEX_CLI_FRAMEWORK) === null;
    },
    claudeHasRoom: (model) => {
      const pick = p.scheduler()?.placeNewSession(Date.now(), CLAUDE_CODE_FRAMEWORK);
      const now = pick ? assess(pick, model) : null;
      return now !== null && now.tier === 'measured' && now.eligible && now.bindingPct !== null;
    },
    readLog: (t, wanted) => { const tg = p.telegram(); return tg ? tg.readForStandingRule(t, wanted) : Promise.reject(new Error('no message log')); },
    logVersion: (t) => { const tg = p.telegram(); if (!tg) throw new Error('no message log'); return tg.getTopicContentVersion(t); },
  };
  return async (topicKey, patch) => {
    const standing = await standingEngineRuleAllows(topicKey, patch, deps);
    if (standing.ok) return standing;
    const ordered = await orderedModelAllows(topicKey, patch, deps);
    return ordered.ok || ordered.reason !== 'not-an-ordered-model' ? ordered : standing;
  };
}
