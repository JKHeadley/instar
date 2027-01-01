/**
 * accountSetupToken: the weekly level of a pool account, read with that account's own long-lived token
 * (`claude setup-token`). The usage page refuses such a token, so one very small model call is made and
 * the level is taken from the `rate_limit_event` that Claude Code prints beside its answer.
 *
 * The pair (account id, name of the vault entry) stands in this machine's own setup, never in the pool
 * entry that other machines receive. The token itself is only in the vault, in this process and in the
 * environment of that one child: never in an argument, a log line or an error text.
 *
 * RULE 3.1 RATIONALE
 * Criticality: low. A reading only: nothing is started, stopped or signed in because of it.
 * Frequency: one call per named account and poll (15 minutes). An account without a pair makes none.
 * Stability: semi-stable. `rate_limit_event` is not documented; its real form is pinned as a fixture.
 * Fallback: a changed form reads as "no level", which is logged; it is never a zero.
 * Verdict: deterministic parse of the CLI's own structured lines, never of the model's wording.
 */
import fs from 'node:fs';
import { classifyClaudeAuthFailure, isUsageLimitOutput } from './claudeChildAuth.js';
import { classifyFreshProbe, freshProbeEnv, runFreshProbeProcess, type FreshProbeRunnerDeps } from './freshLoginProbe.js';
import { getFeatureMetricsRecorder } from './CircuitBreakingIntelligenceProvider.js';
import { CLAUDE_CODE_FRAMEWORK } from './frameworkFacts.js';
import { isCapacityUnavailable, wrapIntelligenceWithSpawnCap } from './SpawnCapIntelligenceProvider.js';
import type { AccountQuotaSnapshot } from './SubscriptionPool.js';

/** One row of `subscriptionPool.setupTokens`. Names only. */
export interface SetupTokenPair { accountId: string; vaultName: string; createdOn?: string }

export type SetupTokenReading =
  | { kind: 'level'; snap: AccountQuotaSnapshot }
  | { kind: 'refused' }
  | { kind: 'no-level'; reason: string };

/** The scope under which Claude Code reports Fable's own weekly limit. */
const FABLE_SCOPE = '264d05e766ec';
/** A refusal counts only when a second call, this long after the first, is refused too. */
const SECOND_TRY_MS = 3_000;

/**
 * The vault name an account may use, or null. The pair must be written down, stand there once, and the
 * name must be the one that belongs to this account id: a row that names another account's entry is not
 * used. The exact comparison also keeps out dots, which the vault would read as a path.
 */
export function setupTokenNameFor(pairs: unknown, accountId: string): string | null {
  if (!Array.isArray(pairs) || !accountId) return null;
  const rows = pairs.filter((p): p is SetupTokenPair => Boolean(p) && typeof p === 'object');
  const own = rows.filter((p) => p.accountId === accountId);
  const name = `claude_oauth_token_${accountId.replace(/[^A-Za-z0-9]/g, '_')}`;
  if (own.length !== 1 || own[0].vaultName !== name) return null;
  return rows.filter((p) => p.vaultName === name).length === 1 ? name : null;
}

const object = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);

/** One window. Claude Code writes the level as a fraction from 0 to 1 and the reset in seconds. */
function windowOf(v: unknown): { utilizationPct: number; resetsAt: string } | undefined {
  const w = object(v);
  const reset = w?.resetsAt ?? w?.resets_at;
  if (typeof w?.utilization !== 'number' || !Number.isFinite(w.utilization)) return undefined;
  return {
    utilizationPct: Math.round(w.utilization * 1000) / 10,
    resetsAt: typeof reset === 'number' && Number.isFinite(reset) ? new Date(reset * 1000).toISOString() : '',
  };
}

/** What one finished call says about the account. Pure. */
export function readSetupTokenOutput(stdout: string, nowIso: string): SetupTokenReading {
  let info: Record<string, unknown> | null = null;
  let result: string | null = null;
  for (const line of stdout.split('\n')) {
    let row: Record<string, unknown> | null;
    try { row = object(JSON.parse(line)); } catch { continue; } // @silent-fallback-ok: a line that is not JSON is not an event
    if (row?.type === 'rate_limit_event') info = object(row.rate_limit_info) ?? info;
    if (row?.type === 'result') result = line;
  }
  if (result && classifyClaudeAuthFailure(result) === 'rejected') return { kind: 'refused' };
  const windows = object(info?.unifiedWindows);
  const snap: AccountQuotaSnapshot = { source: 'claude-code-usage-screen', measuredAt: nowIso };
  const five = windowOf(windows?.five_hour);
  if (five) snap.fiveHour = five;
  const seven = windowOf(windows?.seven_day);
  if (seven) snap.sevenDay = seven;
  // Another model's call lists Fable under `others`, by scope; Fable's own call names it in `claimed`.
  const scopes = object(info?.usageScopes);
  const claimed = object(scopes?.claimed);
  const fable = windowOf(claimed?.usage_scope === FABLE_SCOPE ? claimed : object(scopes?.others)?.[FABLE_SCOPE]);
  if (fable) snap.fable = fable;
  if (seven) return { kind: 'level', snap };
  if (result && isUsageLimitOutput(result)) {
    // The week is used up and the answer names no window: full, reset unknown. A session or model limit says nothing about the week.
    if (/\bweekly limit\b/i.test(result)) return { kind: 'level', snap: { ...snap, sevenDay: { utilizationPct: 100, resetsAt: '' } } };
    return { kind: 'no-level', reason: 'another-limit' };
  }
  return { kind: 'no-level', reason: result ? 'no-limit-message' : 'no-answer' };
}

type Admit = <T>(work: () => Promise<T>) => Promise<T | null>;

const underSpawnCap: Admit = async (work) => {
  let out: Awaited<ReturnType<typeof work>> | null = null;
  const capped = wrapIntelligenceWithSpawnCap({ evaluate: async () => { out = await work(); return ''; } } as never);
  try { await capped?.evaluate('setup-token-level', {} as never); }
  catch (err) { if (!isCapacityUnavailable(err)) throw err; }
  return out;
};

/** `answered`: this very token has answered a real call since the server started. */
export interface OwnTokenStart { token: string | null; answered: boolean }

export interface SetupTokenReader {
  (accountId: string): Promise<SetupTokenReading | null>;
  /**
   * How a session of this account starts. Null: nothing is set for it, as without this module. A row without a
   * usable token (missing, refused, wrong name): `token` null, and only this account's stored sign-in may step in.
   */
  forSession(accountId: string): OwnTokenStart | null;
  /** Latest completed read of the exact configured session token, without exposing it. */
  latestRefusalAt?(accountId: string): number | null;
  latestAnswerAt?(accountId: string): number | null;
}

export interface SetupTokenReaderDeps {
  run: FreshProbeRunnerDeps;
  /** `subscriptionPool.setupTokens`, read on every call. */
  pairs: () => unknown;
  /** Local enrollment identity, used only to invalidate repair evidence when a slot changes. */
  binding?: (accountId: string) => string | null;
  /** One entry of the vault, by its exact name. */
  readSecret: (name: string) => unknown;
  /** Runs one child under the machine's cap for such calls; null when there is no room now. Injected for tests. */
  admit?: Admit;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  log: (m: string) => void;
}

/**
 * Reads the level of one account with its own token. Null: the account has no pair, or this machine does
 * not hold the token; then everything is as without this module.
 */
export function buildSetupTokenReader(deps: SetupTokenReaderDeps): SetupTokenReader {
  const now = deps.now ?? (() => Date.now());
  const admit = deps.admit ?? underSpawnCap;
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms); }));
  /** The token that was refused, by account: not asked again until the vault holds another one. */
  const refused = new Map<string, string>();
  const held = (accountId: string): { name: string; token: string } | null => {
    const name = setupTokenNameFor(deps.pairs(), accountId);
    if (!name) return null;
    let token: unknown;
    try { token = deps.readSecret(name); } catch { token = null; } // @silent-fallback-ok: said in the next line
    if (typeof token === 'string' && token) return { name, token };
    deps.log(`[SetupToken] account ${accountId}: ${name} is not in this machine's vault`);
    return null;
  };
  const answered = new Map<string, string>();
  const measuredBinding = new Map<string, string>();
  const matches = (id: string) => !deps.binding || measuredBinding.get(id) === deps.binding(id);
  const latest = new Map<string, { token: string; at: number }>();
  const rejectedAt = new Map<string, number>();
  const latestRefusalAt = (id: string): number | null => {
    const denied = refused.get(id);
    if (!denied || !matches(id) || forSession(id) === null || held(id)?.token !== denied) return null;
    return rejectedAt.get(id) ?? null;
  };
  const latestAnswerAt = (accountId: string): number | null => {
    const read = latest.get(accountId);
    return read && matches(accountId) && forSession(accountId)?.token === read.token ? read.at : null;
  };
  const forSession = (accountId: string): OwnTokenStart | null => {
    const pairs = deps.pairs();
    if (!Array.isArray(pairs) || !pairs.some((row) => object(row)?.accountId === accountId && object(row)?.startsSessions === true)) return null;
    const token = held(accountId)?.token ?? null;
    return token !== null && refused.get(accountId) !== token ? { token, answered: answered.get(accountId) === token } : { token: null, answered: false };
  };
  return Object.assign(async (accountId: string): Promise<SetupTokenReading | null> => {
    const own = held(accountId);
    if (!own) return null;
    const { name, token } = own;
    if (refused.get(accountId) === token) return { kind: 'refused' };
    const binding = deps.binding?.(accountId);
    const once = async (): Promise<SetupTokenReading> => {
      fs.mkdirSync(deps.run.cwd, { recursive: true });
      // A login folder of its own that nobody signs in to: nothing but this token can answer.
      const env = { ...freshProbeEnv((deps.run.env ?? (() => process.env))(), deps.run.cwd), CLAUDE_CODE_OAUTH_TOKEN: token };
      const call = () => runFreshProbeProcess(deps.run, env);
      const out = await admit(call);
      if (!out) return { kind: 'no-level', reason: 'not-started' };
      try {
        const { verdict, usage } = classifyFreshProbe(out);
        getFeatureMetricsRecorder()?.record({ feature: 'QuotaPoller.setupTokenLevel', kind: 'llm', outcome: verdict === 'refused' ? 'error' : 'fired', ...usage, framework: CLAUDE_CODE_FRAMEWORK, door: `${CLAUDE_CODE_FRAMEWORK}-cli` } as never);
      } catch { /* @silent-fallback-ok: a count must never break the reading */ }
      return readSetupTokenOutput(out.stdout, new Date(now()).toISOString());
    };
    let reading: SetupTokenReading;
    try {
      reading = await once();
      if (reading.kind === 'refused') { await wait(SECOND_TRY_MS); reading = await once(); }
    } catch { reading = { kind: 'no-level', reason: 'call-failed' }; } // @silent-fallback-ok: logged below; the error text could hold the environment
    if (binding) measuredBinding.set(accountId, binding);
    else measuredBinding.delete(accountId);
    if (reading.kind === 'refused') {
      refused.set(accountId, token);
      rejectedAt.set(accountId, now());
    } else {
      refused.delete(accountId);
      rejectedAt.delete(accountId);
    }
    if (reading.kind === 'level' || (reading.kind === 'no-level' && reading.reason === 'another-limit')) {
      answered.set(accountId, token);
      latest.set(accountId, { token, at: now() });
    } else latest.delete(accountId);
    deps.log(`[SetupToken] account ${accountId}: ${name} ${reading.kind === 'refused' ? 'refused twice (401); not asked again until it is replaced'
      : reading.kind === 'level' ? 'ok' : `gave no level (${reading.reason})`}`);
    return reading;
  }, { forSession, latestAnswerAt, latestRefusalAt });
}
