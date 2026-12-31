/**
 * What an agent may set in a Telegram conversation that has no verified operator. The generic profile write refuses all of
 * it there, so a conversation in which only the agent writes could never be changed: nobody is there who could be asked.
 * This decides whether one such write is carried. Everything is read anew at each write, and whatever is missing, unknown or
 * unreadable is a no.
 *
 * The first thing is the engine (Claude Code or Codex, in either direction), the model, or both. Nobody but the owner may
 * ever have written there, no message of the owner may wait for an answer, the engine was never set or an agent set it, and
 * the engine it goes to has measured room, or the change would end in a session that cannot answer.
 *
 * The second is model, thinking mode and effort on the engine it has, in the worker conversations the setting names.
 *
 * The third thing is two exact changes of model that the owner ordered for every conversation (ORDERED_MODELS). It needs no
 * list, but the proof of that order, and a choice that is older than it. It opens nothing further: see ORDERED_MODEL_MARK.
 *
 * Its limit: the log is this machine's. A person's message that only another, unavailable machine saw can be missed; no
 * question goes to the other machines. For the second thing the list of commissioned workers stands against that.
 */
import { createHash } from 'node:crypto';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';
import { KNOWN_CODEX_MODEL_IDS } from './ModelTierEscalation.js';
import type { QuotaAwareScheduler } from './QuotaAwareScheduler.js';
import type { SessionManager } from './SessionManager.js';
import type { SubscriptionAccount } from './SubscriptionPool.js';
import type { TopicProfileResolver } from './TopicProfileResolver.js';
import type { TopicProfileStore } from './TopicProfileStore.js';
import { isOperatorsOwnRow, type LogRowLike } from './topicCreationProvenance.js';
import type { TeamConfinement } from '../users/TeamConfinement.js';
import type { TopicOperatorStore } from '../users/TopicOperatorStore.js';
import { assessAccount, classifyLaunchModel } from './windowAwareChoice.js';

/**
 * The engine picked when the conversation was created. The owner can pick there too, so this alone says nothing: it counts
 * only for the worker conversations the rule names, whose setup is known to have picked Codex.
 */
const SET_AT_CREATION = 'system:dashboard-create';
export const STANDING_RULE_PRINCIPAL = 'standing-rule';
/** The mark of a setting or an engine an agent changed. A person's choice never carries it. */
const WORKER_SETTING = `${STANDING_RULE_PRINCIPAL}:worker`;
const SETTINGS = ['model', 'thinkingMode', 'effort'];
type CoveredEngine = typeof CLAUDE_CODE_FRAMEWORK | typeof CODEX_CLI_FRAMEWORK;
/** framework null = a model alone, on the engine the conversation has. */
interface Target { framework: CoveredEngine | null; model: string | null }
const covered = (f: unknown): f is CoveredEngine => f === CLAUDE_CODE_FRAMEWORK || f === CODEX_CLI_FRAMEWORK;
/** What the caller is told where a person's first message in the conversation would change nothing. */
export const STANDING_RULE_REPLIES: Readonly<Record<string, string>> = {
  'no-measured-room-at-the-destination': 'No account of that engine has measured room right now, so I left this conversation as it is. Try again when one has.',
  'a-message-waits-for-an-answer': 'A message here still waits for an answer. Answer it first, then switch.',
  'already-on-that-engine': 'This conversation is already on that engine.',
};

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
  /** Those others, and whether the agent itself wrote after the last of them. */
  people: LogRowLike[];
  answered: boolean;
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
  /** That binding names the owner. */
  boundToOwner: (topicId: number) => boolean;
  /** true = a team member's, null = unknown. */
  confined: (topicId: number) => boolean | null;
  /** Listed in `sessions.standingSessions`, with a session of this server running for it. */
  runsStandingSession: (topicId: number) => boolean;
  /** `untouched` = no record that anybody ever set anything here, and the engine is the general default. */
  engine: (topicId: number) => { framework: string; setBy: string | null; untouched: boolean };
  /** Changes with every write to the profile; waiting = a pin is parked, or a change is recorded and not applied. */
  profile: (topicId: number) => { revision: string; waiting: boolean; model: string | null; chosenAt: string | null };
  /** The account the server would choose for this engine has room by a current reading, also for this model. */
  hasRoom: (framework: CoveredEngine, model: string | null) => boolean;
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

/** What stands against another engine or model, by everything that can be read at once, without the log. Null = nothing. */
function engineObjection(topicId: number, rule: StandingEngineRule | null, target: Target, deps: StandingEngineRuleDeps): string | null {
  const { framework, setBy, untouched } = deps.engine(topicId);
  if (!covered(framework)) return 'not-on-a-covered-engine';
  if (target.framework === framework && target.model === null) return 'already-on-that-engine';
  // The mark of the creation is a person's or an agent's; only the list of workers says which.
  const byAgent = setBy?.startsWith(`${STANDING_RULE_PRINCIPAL}:`) || (setBy === SET_AT_CREATION && rule?.workerTopics.includes(topicId));
  if (!untouched && !byAgent) return 'engine-was-chosen-or-unknown';
  if (deps.profile(topicId).waiting) return 'another-setting-is-waiting';
  if ((deps.hasBinding(topicId) && !deps.boundToOwner(topicId)) || deps.confined(topicId) !== false) return 'someone-elses-or-unknown';
  return deps.hasRoom(target.framework ?? framework, target.model) ? null : 'no-measured-room-at-the-destination';
}

/** Written by the owner, told by the number Telegram gave: no team member's phone and no mirrored agent. */
const ownersRow = (e: LogRowLike, owner: string | null): boolean => owner !== null && e.fromUser === true && String(e.telegramUserId ?? '') === owner && !e.teamPhone && !e.rowOrigin;

/** The same question for a setting on the engine the conversation has. */
function settingObjection(topicId: number, rule: StandingEngineRule, deps: StandingEngineRuleDeps): string | null {
  const { framework, setBy } = deps.engine(topicId);
  if (!covered(framework)) return 'not-on-a-covered-engine';
  // The general token proves nobody: the owner's dashboard writes with it too.
  if (setBy !== SET_AT_CREATION && !setBy?.startsWith(`${STANDING_RULE_PRINCIPAL}:`)) return 'settings-were-chosen-or-unknown';
  if (deps.profile(topicId).waiting) return 'another-setting-is-waiting';
  return foreign(topicId, rule, deps);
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
    const rule = parseRule(raw);
    if (!rule && raw !== undefined && raw !== null) return no('rule-unreadable');
    const topicId = Number(topicKey);
    const settings = Object.keys(patch).length > 0 && Object.entries(patch).every(([k, v]) => SETTINGS.includes(k) && typeof v === 'string' && v !== '');
    // On the list a model is one of the settings; elsewhere a model alone meets the conditions of an engine.
    const modelAlone = settings && Object.keys(patch).join() === 'model' && !rule?.workerTopics.includes(topicId);
    const setting = settings && !modelAlone;
    if (!settings && (!covered(patch.framework) || Object.keys(patch).some((k) => k !== 'framework' && k !== 'model'))) return no('not-a-covered-change');
    if (setting && !rule) return no('no-standing-rule');
    const target: Target | null = setting ? null : { framework: covered(patch.framework) ? patch.framework : null, model: typeof patch.model === 'string' ? patch.model : null };
    const objects = (r: StandingEngineRule | null) => (target ? engineObjection(topicId, r, target, deps) : settingObjection(topicId, r!, deps));
    const against = objects(rule);
    if (against) return no(against);

    const read = JSON.stringify(rule);
    // Taken before the read, so a message that arrives during it or after it is noticed.
    const versions = () => `${deps.logVersion(topicId)}:${deps.profile(topicId).revision}`;
    const before = versions();
    const log = await deps.readLog(topicId, rule ?? { topicId: 0, messageId: 0 });
    // A worker may never have posted a line, so a setting does not ask for one.
    if (!log.reachesBack || (log.rows === 0 && !setting)) return no('log-incomplete');
    const owner = deps.ownerUid();
    if (setting ? log.others > 0 : !log.people.every((e) => ownersRow(e, owner))) return no('a-person-wrote-there');
    // Another engine does not get the whole conversation so far: what the owner asked last is answered first.
    if (target && !log.answered) return no('a-message-waits-for-an-answer');
    return {
      ok: true,
      authorizedBy: WORKER_SETTING,
      // The read and the wait for the lock take time. A message, a choice, an operator or a changed setting that arrived meanwhile wins;
      // the next attempt reads the log anew.
      stillHolds: () => {
        const now = parseRule(deps.rule());
        return JSON.stringify(now) === read && versions() === before && objects(now) === null;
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
  profiles: Pick<TopicProfileStore, 'get'>;
  resolver: Pick<TopicProfileResolver, 'resolve'>;
  /** Not read any more: whether an engine is full no longer decides. The server still hands it over. */
  accounts?: () => SubscriptionAccount[];
  scheduler: () => Pick<QuotaAwareScheduler, 'placeNewSession'> | null;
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
    boundToOwner: (t) => { const b = p.operators()?.getBinding(t); const owner = p.telegram()?.getOwnerUserId(); return b?.platform === 'telegram' && !!owner && b.uid === String(owner); },
    confined: (t) => p.confinement().isConfined(`telegram:${t}`),
    runsStandingSession: (t) => {
      const session = p.telegram()?.getSessionForTopic(t);
      return !!session && p.sessions.getStandingSessions().includes(`topic:${t}`) && p.sessions.isSessionAlive(session);
    },
    engine: (t) => {
      const now = p.resolver.resolve(String(t)); const e = p.profiles.get(t);
      return { framework: now.framework, setBy: e?.current?.updatedBy ?? null, untouched: !e?.current && !e?.previous && now.sources.framework === 'global-default' };
    },
    profile: (t) => { const e = p.profiles.get(t); return { revision: JSON.stringify(e), waiting: !!e?.parked || !!e?.intendedProfile, model: e?.current?.model ?? null, chosenAt: e?.current?.updatedAt ?? null }; },
    hasRoom: (framework, model) => {
      const pick = p.scheduler()?.placeNewSession(Date.now(), framework);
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
