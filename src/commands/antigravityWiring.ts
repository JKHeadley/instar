/**
 * Antigravity (antigravity-cli) and internal Gemini door wiring for startServer.
 *
 * Lives outside src/commands/server.ts because that file's startup function is at
 * the TypeScript compiler's control-flow limit (TS2563), like recoveryMainWiring.ts.
 * Each export is one boot phase. server.ts calls it at the point where the code
 * used to sit, so the boot order and the behavior are unchanged.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pc from 'picocolors';
import { detectClaudePath } from '../core/Config.js';
import { wrapIntelligenceWithCircuitBreaker } from '../core/CircuitBreakingIntelligenceProvider.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, ANTIGRAVITY_CLI_FRAMEWORK, PI_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { sendDeterministicTelegramNotice } from '../messaging/telegram-origin/OriginDeterministicSend.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import type { AutoUpdater } from '../core/AutoUpdater.js';
import type { EnrollmentWizard } from '../core/EnrollmentWizard.js';
import type { LeaseCoordinator } from '../core/LeaseCoordinator.js';
import type { DroppedOriginRegistry } from '../core/RollbackUnmerge.js';
import type { SessionManager } from '../core/SessionManager.js';
import type { StateManager } from '../core/StateManager.js';
import type { SubscriptionPool } from '../core/SubscriptionPool.js';
import type { InstarConfig, IntelligenceProvider } from '../core/types.js';
import type { UpdateChecker } from '../core/UpdateChecker.js';
import type { LiveConfig } from '../config/LiveConfig.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';
import type { AgyServerLate } from './server.js';
import { agyCredentialedPeerTargets, agyNoRedirectFetch, AgyPeerRefusalLog, makeAgyPeerPost, agyHandshakeSelection, type AgyPeerSelection } from '../providers/adapters/antigravity-cli/peerTargets.js';

/** One refusal log per server, shared by every caller, so a refusal is logged once per incident. */
const agyPeerRefusalLog = new AgyPeerRefusalLog((line) => console.warn(line));

/**
 * T3: true when the Telegram topic is the lifeline, or its verified operator (recorded from an
 * authenticated message, never a name) is the owner. Anything else is null = not known to be his.
 */
export function agyTopicBoundToOwner(
  topicId: number | undefined,
  lifelineTopicId: number | null,
  ownerUid: number | null | undefined,
  operators: { getOperator(topicId: number): { platform: string; uid: string } | null } | null,
): true | null {
  if (typeof topicId !== 'number') return null;
  if (lifelineTopicId !== null && topicId === lifelineTopicId) return true;
  if (!ownerUid) return null;
  const op = operators?.getOperator(topicId) ?? null;
  return op?.platform === 'telegram' && op.uid === String(ownerUid) ? true : null;
}

/** This agent's other machines that may receive its bearer token: the mesh's machines, else guarded last-known addresses. */
function agyPeerSelectionFor(L: AgyServerLate, config: InstarConfig): AgyPeerSelection {
  let selfId: string | null | undefined;
  try { selfId = L.meshSelfId(); } catch { /* @silent-fallback-ok — reported as discovery-failed, never an empty list */ return { outcome: 'discovery-failed', targets: [], refusals: [] }; }
  const sel = agyCredentialedPeerTargets({
    readMesh: () => L.resolvePeerUrls()?.() ?? [],
    readPool: () => L.listPoolMachines()?.() ?? [],
    selfId,
    extraHostSuffixes: (config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist,
  });
  agyPeerRefusalLog.observe(sel);
  return sel;
}

/** The targets only (readings and day counts): a failed discovery means no peers this round. */
function agyPeerTargetsFor(L: AgyServerLate, config: InstarConfig): Array<{ machineId: string; url: string }> {
  return agyPeerSelectionFor(L, config).targets;
}

// Late-bound handles shared across the boot phases below (each is set by the phase
// that builds it, or by server.ts through setAgyLateRefs).
/** D92: replay conversations held in the Antigravity capacity wait (set where SessionManager's seams are wired). */
let _agyOnWallLifted: (() => void) | null = null;
/** The boot canary's pool inputs (accounts, gate, machine), set once the quota gate is built later in boot. */
let _agyCanaryPool: (() => Pick<import('../providers/adapters/antigravity-cli/canaryAtBoot.js').CanaryAtBootInput, 'accounts' | 'gate' | 'machineDir' | 'machineId'>) | null = null;
/**
 * requests-D A4/A9/A15/A16/A20/A21: the internal Gemini door's records, provider and pace
 * log, built early in boot (intelligence setup) and used later by the key boot
 * (ask card, AI Studio tier verifier, key creation) once the Work Board is up.
 */
let _giBoot: {
  records: import('../providers/gemini-internal/internalKeyRecords.js').GeminiInternalKeyRecords;
  provider: import('../providers/gemini-internal/GeminiInternalProvider.js').GeminiInternalProvider;
  paceLog: import('../providers/gemini-internal/paceLog.js').GeminiPaceLog;
  readKey: () => string | null;
  writeKey: (key: string) => void;
} | null = null;
/** A9/A16: the AI Studio tier verifier, once built (the provider's 429 triggers reach it lazily). */
let _giTierVerifier: import('../providers/gemini-internal/aiStudioTierReader.js').AiStudioTierVerifier | null = null;
/** A20: the External Operation gate, once built (later in boot); absent = the owner's approval is the authority. */
let _extOperationGateRef: import('../core/ExternalOperationGate.js').ExternalOperationGate | null = null;
/** A13/P12/P9: one deterministic owner notice to the alerts topic (deduped by key), via the D94 outbox. */
let _agyOwnerAlert: ((text: string, key: string) => void) | null = null;
/** D106: who holds a conversation's lease (set where the ownership registry is built; null = unwired). */
let _agyConversationOwnerOf: ((sessionKey: string) => string | null) | null = null;
/** D113: the never-silent store, so an Antigravity wall notice covers the waiting messages. */
let _agyNeverSilentStore: import('../monitoring/neverSilent/NeverSilentStore.js').NeverSilentStore | null = null;

/**
 * D92: true when an Antigravity capacity wait already HELD this conversation's message in
 * SessionManager (replayed when an account resets) and sent the one notice; logged once.
 */
export async function agyHeldInCapacityWait(err: unknown, label: string): Promise<boolean> {
  if (!(await import('../providers/adapters/antigravity-cli/agyServerWiring.js')).agyConversationHeldBySessionManager(err)) return false;
  console.log(`${label} held in the Antigravity capacity wait (replayed when an account resets)`);
  return true;
}

/** The intelligence source line when antigravity-cli is the engine and no other door serves internal calls. */
export const AGY_NO_INTERNAL_DOOR_SOURCE = 'none — antigravity-cli never powers internal checks (Google terms), and no other '
  + 'model door was found on this machine. Add one of the suggested routes to restore '
  + 'LLM-gated features (tone gate, sentinels, extractors).';

/** The credit verification coordinator, once built (the closure repair routes runs to it, B1). */
let agyCreditCoordinatorRef: import('../providers/adapters/antigravity-cli/creditVerification.js').AgyCreditVerificationCoordinator | null = null;

/** Should-fix 3: peers' served grant shares (verified pool members), by machine. */
const agyPeerGrantShares = new Map<string, { share: import('../providers/adapters/antigravity-cli/creditVerification.js').CreditGrantShare; atMs: number }>();
/** A peer share older than two pulls is not used (D46). */
export const AGY_PEER_GRANT_SHARE_MAX_AGE_MS = 20 * 60_000;

/** The peer grant shares no older than two pulls. */
export function agyFreshPeerGrantShares(nowMs: number): import('../providers/adapters/antigravity-cli/creditVerification.js').CreditGrantShare[] {
  return [...agyPeerGrantShares.values()].filter((v) => nowMs - v.atMs <= AGY_PEER_GRANT_SHARE_MAX_AGE_MS).map((v) => v.share);
}

/**
 * Should-fix 2: unfinished agy runs on an account on THIS machine: the gate's reservations
 * plus the live Antigravity sessions and jobs SessionManager runs on it (a pane whose
 * reservation lapsed still counts). Conservative: both are added.
 */
export function agyLocalLiveRuns(
  accountId: string,
  gateLiveRuns: number,
  sessionManager: Pick<SessionManager, 'listRunningSessions'>,
): number {
  let sessions = 0;
  try {
    sessions = sessionManager.listRunningSessions()
      .filter((s) => (s as { framework?: string }).framework === ANTIGRAVITY_CLI_FRAMEWORK && s.subscriptionAccountId === accountId).length;
  } catch { sessions = 1; /* @silent-fallback-ok — unreadable sessions count as busy (no run) */ }
  return gateLiveRuns + sessions;
}

/**
 * B3: install helper C's refuse-all spawn-gate config (every Antigravity spawn refused with
 * a repair record) — never leave the gates unconfigured, which admits everything.
 */
export async function refuseAllAgySpawns(reason: string): Promise<void> {
  try {
    const m = await import('../providers/adapters/antigravity-cli/admission.js');
    m.configureAgySpawnGatesRefuseAll(reason);
  } catch (err) {
    console.warn(`[antigravity] refuse-all spawn gates not installed: ${err instanceof Error ? err.message : String(err)}`);
  }
  DegradationReporter.getInstance().report({
    feature: 'antigravity.spawn-gates-refuse-all',
    primary: 'Antigravity spawns pass the configured spawn gates',
    fallback: 'every Antigravity spawn is refused until the gates are configured',
    reason,
    impact: 'Antigravity sessions and jobs wait until the agent repairs this; other engines are unaffected.',
  });
}

/**
 * B3 (helper C's expectAgySpawnGates, requests-C §17): at the very start of boot, before the
 * scheduler or messaging can spawn anything, tell the gates they are expected. Until
 * wireAgyQuotaGate installs the real config, every Antigravity spawn is refused ("the
 * safety checks are still starting"), never admitted as "not configured".
 */
export async function armAgySpawnGatesAtBoot(config: InstarConfig): Promise<void> {
  const agyEnabled = (config.enabledFrameworks ?? []).includes(ANTIGRAVITY_CLI_FRAMEWORK as never);
  try {
    const m = await import('../providers/adapters/antigravity-cli/admission.js');
    m.expectAgySpawnGates(agyEnabled);
  } catch (err) {
    console.warn(`[antigravity] spawn gates not armed at boot: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** A reading no older than this counts as fresh proof of a lift (one reader check). */
export const AGY_FRESH_ROOM_MAX_AGE_MS = 10 * 60_000;

/**
 * The newest fresh Antigravity reading that shows room (its measuredAt), or null. Room means the
 * conversation's model group (Gemini, or Claude & GPT for a Claude/GPT-pinned conversation) is
 * at or above the admission thresholds and the account has no wall on that group. A held
 * conversation whose last replay try is older than this replays at once (agyHeldReplayDecision, at most once per 10 min).
 */
export function agyFreshRoomAtMs(
  accounts: ReadonlyArray<{ id: string; framework?: string; status?: string; lastQuota?: unknown }>,
  nowMs: number,
  qf: Pick<typeof import('../providers/adapters/antigravity-cli/quotaFailover.js'), 'groupReadingFromSnapshot' | 'ANTIGRAVITY_THRESHOLD_DEFAULTS'>,
  wallUntil: (accountId: string, nowMs: number) => number | null,
  group: 'gemini' | 'claude-gpt' = 'gemini',
): number | null {
  let best: number | null = null;
  for (const a of accounts) {
    if (a.framework !== ANTIGRAVITY_CLI_FRAMEWORK || a.status === 'disabled') continue;
    const r = qf.groupReadingFromSnapshot(a.lastQuota as never, nowMs, group);
    if (!r || nowMs - r.measuredAtMs > AGY_FRESH_ROOM_MAX_AGE_MS || r.measuredAtMs > nowMs + 60_000) continue;
    if (r.fiveHourRemainingPct === null || r.weeklyRemainingPct === null) continue;
    if (r.fiveHourRemainingPct < qf.ANTIGRAVITY_THRESHOLD_DEFAULTS.minFiveHourPct || r.weeklyRemainingPct < qf.ANTIGRAVITY_THRESHOLD_DEFAULTS.minWeeklyPct) continue;
    let walled = true;
    try { walled = wallUntil(a.id, nowMs) !== null; } catch { walled = true; /* @silent-fallback-ok — unknown wall: not proof of a lift */ }
    if (walled) continue;
    if (best === null || r.measuredAtMs > best) best = r.measuredAtMs;
  }
  return best;
}

/** server.ts hands over the handles it builds after the Antigravity phases ran. */
export function setAgyLateRefs(refs: {
  extOperationGate?: typeof _extOperationGateRef;
  neverSilentStore?: typeof _agyNeverSilentStore;
  conversationOwnerOf?: typeof _agyConversationOwnerOf;
}): void {
  if (refs.extOperationGate !== undefined) _extOperationGateRef = refs.extOperationGate;
  if (refs.neverSilentStore !== undefined) _agyNeverSilentStore = refs.neverSilentStore;
  if (refs.conversationOwnerOf !== undefined) _agyConversationOwnerOf = refs.conversationOwnerOf;
}

/** A13: at the very start of boot, put back the default engine a downgrade repointed. */
export async function restoreAgyDefaultAtBoot(config: InstarConfig): Promise<void> {
  // A13 (D68, round-9 P16): before anything reads the default engine for routing, put back
  // the default an Antigravity downgrade repointed (config.json is rewritten by the restore;
  // the in-memory config is reloaded from it). A conflict goes to the repair record.
  try {
    const { restoreAgyDefaultAfterUpgrade, readAgyDefaultFromConfig } = await import('../providers/adapters/antigravity-cli/frameworkPinHold.js');
    const back = restoreAgyDefaultAfterUpgrade(config.stateDir);
    if (back.outcome === 'restored') {
      const fw = readAgyDefaultFromConfig(config.stateDir);
      if (fw) {
        (config as { framework?: string }).framework = fw;
        const sess = (config as { sessions?: { framework?: string } }).sessions;
        if (sess && typeof sess === 'object') sess.framework = fw;
      }
    } else if (back.outcome === 'conflict') {
      const { DegradationReporter: DefaultRestoreReporter } = await import('../monitoring/DegradationReporter.js');
      DefaultRestoreReporter.getInstance().report({
        feature: 'antigravity.default-restore-conflict',
        primary: 'the default engine comes back after an upgrade',
        fallback: 'the newer default engine setting is kept',
        reason: `the default engine changed while it was set aside (now ${String(back.current ?? 'unset')})`,
        impact: 'Your agent keeps the engine setting that was changed while it ran the older release.',
      });
    }
  } catch (err) {
    // @silent-fallback-ok (logged): the restore retries at the next boot.
    console.warn(`[antigravity] default-engine restore skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Registers the antigravity-cli adapter and starts the review-lane canary in the background. */
export async function registerAgyAdaptersAtBoot(config: InstarConfig): Promise<void> {
  // antigravity-cli adapter — registers when enabledFrameworks contains it
  // and the agy binary is present. Session/job framework only: it never
  // serves internal LLM calls (Google terms clause 6; internalProviderGap).
  try {
    const { registerAntigravityCliAdapters } = await import('../providers/bootRegistration.js');
    const agyRegistration = await registerAntigravityCliAdapters({
      agentId: config.projectName,
      ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}),
      ...(config.sessions?.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]
        ? { agyPath: config.sessions.frameworkBinaryPaths[ANTIGRAVITY_CLI_FRAMEWORK] }
        : {}),
      ...(config.sessions?.frameworkDefaultModels?.[ANTIGRAVITY_CLI_FRAMEWORK]
        ? { model: config.sessions.frameworkDefaultModels[ANTIGRAVITY_CLI_FRAMEWORK] }
        : {}),
    });
    if (agyRegistration.skippedReason === 'antigravity-binary-missing') {
      console.log(pc.yellow('  Providers registry: antigravity-cli enabled but the agy binary is missing — install with: brew install --cask antigravity-cli'));
    } else if (!agyRegistration.skippedReason) {
      const agyIds = [...agyRegistration.registered, ...agyRegistration.alreadyRegistered];
      console.log(pc.green(`  Providers registry: ${agyIds.join(', ')} registered`));
      // Review-lane canary on a new agy version (spec §3.4/§4.3): the first boot on a
      // version with no record runs it once in the background, so an agy upgrade is
      // re-proven read-only without anyone remembering to. Never blocks boot.
      void (async () => {
        try {
          const { maybeRunAgyCanaryAtBoot } = await import('../providers/adapters/antigravity-cli/canaryAtBoot.js');
          // The pool (accounts, quota gate, machine id) is built later in boot: wait for it
          // (bounded) so the canary places on a pool account and checks the gate.
          const poolDeadline = Date.now() + 180_000;
          while (!_agyCanaryPool && Date.now() < poolDeadline) await new Promise((r) => setTimeout(r, 2_000));
          const pool = _agyCanaryPool ? _agyCanaryPool() : {};
          const outcome = await maybeRunAgyCanaryAtBoot({
            agentId: config.projectName,
            ...pool,
            // D67: wait for ONE peer pull first (bounded) so a peer's pass is reused.
            awaitPeerPull: async () => {
              const { activeAntigravityPeerReadings } = await import('../providers/adapters/antigravity-cli/peerReadings.js');
              const deadline = Date.now() + 120_000;
              while (!activeAntigravityPeerReadings() && Date.now() < deadline) await new Promise((r) => setTimeout(r, 2_000));
              await activeAntigravityPeerReadings()?.firstPull(15_000);
            },
            ...(config.sessions?.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]
              ? { agyPath: config.sessions.frameworkBinaryPaths[ANTIGRAVITY_CLI_FRAMEWORK] }
              : {}),
          });
          if (outcome.ran) console.log(`  antigravity-cli review canary: agy ${outcome.version} → ${outcome.verdict}`);
        } catch (err) {
          console.warn(`  antigravity-cli review canary failed to run (non-fatal; reviews keep their read-only flags): ${err instanceof Error ? err.message : err}`);
        }
      })();
    }
  } catch (err) {
    console.warn(`  Providers registry: antigravity-cli registration failed (non-fatal): ${err instanceof Error ? err.message : err}`);
  }
}

/** D42/D55: runs before the topic framework stores read their files. */
export async function restoreAgyPinsAtBoot(config: InstarConfig): Promise<void> {
  // D42/D55: put back Antigravity topic pins a downgrade set aside. It writes the files
  // directly (no replication delta), so it MUST run before the topic stores read them.
  try {
    const { restoreAgyPinsAfterUpgrade } = await import('../providers/adapters/antigravity-cli/frameworkPinHold.js');
    const pins = restoreAgyPinsAfterUpgrade(config.stateDir);
    if (pins.topics > 0) console.log(pc.green(`  Antigravity topic pins restored after an upgrade: ${pins.topics}`));
    if (pins.conflicts.length) {
      const { DegradationReporter: PinReporter } = await import('../monitoring/DegradationReporter.js');
      PinReporter.getInstance().report({
        feature: 'antigravity.pin-restore-conflict',
        primary: 'topics pinned to Antigravity come back after an upgrade',
        fallback: 'a topic changed while set aside keeps its newer setting',
        reason: `${pins.conflicts.length} topic(s) changed while their Antigravity pin was set aside`,
        impact: 'A few conversations may run on a different engine than before the downgrade.',
      });
    }
  } catch (err) {
    console.warn(`[antigravity] topic pin restore skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** The internal Gemini door as the shared provider, with the source line server.ts logs. */
export interface GeminiInternalDoor { provider: IntelligenceProvider; source: string; servedBy: string }

/**
 * Builds the internal Gemini door used in the internal-provider fallback loop. The
 * returned function builds the door once; later calls return null.
 */
export async function makeGeminiInternalDoor(d: { config: InstarConfig; framework: string; L: AgyServerLate }): Promise<() => Promise<GeminiInternalDoor | null>> {
  const { config, framework, L } = d;
  // The internal Gemini API door (gemini_api_key_internal, never the payg key)
  // sits AFTER the agent's own enabled engines and BEFORE the widened doors
  // (Codex, Pi, Gemini CLI) for an engine that never serves internal calls
  // (Echo decision 2026-12-01: Jev, then this door, then Codex/Pi). Jev is not
  // a shared provider; it answers its Jev-first yes/no points on its own.
  let triedGeminiInternal = false;
  const giPeerDayCounts = new Map<string, { day: string; count: number; atMs: number }>();
  const { frameworkServesInternalCalls: fallbackServes } = await import('../core/internalProviderGap.js');
  const fallbackNeverServes = !fallbackServes(framework);
  // Returns the wrapped provider with its source line (the caller assigns them, so
  // control-flow narrowing of sharedIntelligence stays honest), or null.
  const tryGeminiInternal = async (): Promise<GeminiInternalDoor | null> => {
    if (triedGeminiInternal) return null;
    triedGeminiInternal = true;
    if (!fallbackNeverServes) return null;
    try {
      const { GeminiInternalProvider, GEMINI_INTERNAL_SECRET_NAME, GEMINI_INTERNAL_LABEL } = await import('../providers/gemini-internal/GeminiInternalProvider.js');
      const { SecretStore: GeminiInternalSecretStore } = await import('../core/SecretStore.js');
      const { GeminiInternalKeyRecords, GEMINI_INTERNAL_RECORD_SECRET_NAME } = await import('../providers/gemini-internal/internalKeyRecords.js');
      const giVault = () => new GeminiInternalSecretStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey });
      // D60: one record (consent + verification) in the vault beside the key, so secret sync replicates both together.
      const giRecords = new GeminiInternalKeyRecords({
        read: () => { const v = giVault().get(GEMINI_INTERNAL_RECORD_SECRET_NAME); return typeof v === 'string' ? v : null; },
        write: (json) => { giVault().set(GEMINI_INTERNAL_RECORD_SECRET_NAME, json); },
      });
      // A15 (D97): sheds by lane, Google 429s, the weekly line and target tuning.
      const { GeminiPaceLog, shedLedgerInvocation } = await import('../providers/gemini-internal/paceLog.js');
      const { recordUsageInvocation } = await import('../core/CircuitBreakingIntelligenceProvider.js');
      const giPaceLog = new GeminiPaceLog(config.stateDir);
      const { isInstallConsolePrincipal: giInstallConsole } = await import('../providers/adapters/antigravity-cli/internalKeyAsk.js');
      const gi = new GeminiInternalProvider({
        readKey: () => {
          const v = giVault().get(GEMINI_INTERNAL_SECRET_NAME);
          return typeof v === 'string' && v ? v : null;
        },
        readConsent: () => giRecords.readConsent(),
        readVerification: () => giRecords.readVerification(),
        // A21 (P24): the key's provenance record (written when the agent created the key).
        readProvenance: () => giRecords.readProvenance(),
        paceLog: giPaceLog,
        onShed: (e) => recordUsageInvocation(shedLedgerInvocation(e)),
        // A16 (P19): a billing-type 429 re-reads the tier at once (the verifier is built later).
        onTierRecheckNow: () => { void _giTierVerifier?.verify('repair').catch(() => undefined); },
        // D31: only the verified owner's yes counts (the owner's personKey; 'owner' on a single-owner agent).
        // A12 (P11/P12): setup's bound install console is a consent principal too.
        isVerifiedOwner: (principal) => {
          if ((giInstallConsole as (sd: string, p: string) => boolean)(config.stateDir, principal)) return true;
          const ownerKey = L.workBoardLate.ownerPersonKey?.() ?? null;
          return ownerKey ? principal === ownerKey : principal === 'owner';
        },
        // D23/D23b: signal only — one repair record (deduped by feature), never a Needs-you item.
        onNeedsVerification: (why) => {
          // A9: re-read the tier (a Google 429 is throttled to one read per 10 minutes inside the verifier).
          void _giTierVerifier?.verify(why === 'google-429' ? 'google-429' : 'repair').catch(() => undefined);
          void import('../monitoring/DegradationReporter.js').then(({ DegradationReporter: GiReporter }) => GiReporter.getInstance().report({
            feature: 'gemini-internal.reverify-free-tier',
            primary: "the internal Gemini key runs on a verified free-tier project",
            fallback: 'internal checks use the other doors until the agent re-verifies the tier',
            reason: why,
            impact: 'Internal checks skip the free Gemini key until it is verified again.',
          })).catch(() => undefined);
        },
        // Live pool machines whose vault holds the key (the vault syncs to every machine; 1 when alone).
        liveMachinesHoldingKey: () => Math.max(1, (L.listPoolMachines()?.() ?? []).length),
        // D60: peers' counts for today, from a 10-minute pull; only readings ≤ 2 pulls old (D46).
        peerDayCount: () => {
          const today = gi.dayCount().day;
          const nowMs = Date.now();
          let sum = 0;
          for (const v of giPeerDayCounts.values()) if (v.day === today && nowMs - v.atMs <= 20 * 60_000) sum += v.count;
          return sum;
        },
      });
      _giBoot = {
        records: giRecords,
        provider: gi,
        paceLog: giPaceLog,
        readKey: () => { const v = giVault().get(GEMINI_INTERNAL_SECRET_NAME); return typeof v === 'string' && v ? v : null; },
        writeKey: (key) => { giVault().set(GEMINI_INTERNAL_SECRET_NAME, key); },
      };
      // A15: once a week, raise the pacer targets only when the week had sheds and no Google 429.
      setInterval(() => { try { gi.tuneTargets((l) => console.log(`[gemini-internal] ${l}`)); } catch { /* @silent-fallback-ok — tuning is optional */ } }, 7 * 24 * 60 * 60_000).unref();
      const { setInternalGeminiDayCountSource } = await import('../server/routes.js');
      setInternalGeminiDayCountSource(() => gi.dayCount());
      const pullGiDayCounts = async (): Promise<void> => {
        const list = agyPeerTargetsFor(L, config);
        await Promise.all(list.map(async (peer) => {
          try {
            const r = await fetch(`${peer.url.replace(/\/+$/, '')}/internal-gemini/day-count`, { headers: { Authorization: `Bearer ${config.authToken}` }, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
            if (!r.ok) return;
            const b = await r.json() as { day?: unknown; count?: unknown };
            if (typeof b.day === 'string' && typeof b.count === 'number' && Number.isFinite(b.count) && b.count >= 0) {
              giPeerDayCounts.set(peer.machineId, { day: b.day, count: b.count, atMs: Date.now() });
            }
          } catch { /* @silent-fallback-ok — a dark peer keeps its last count until it ages out */ }
        }));
      };
      void pullGiDayCounts();
      setInterval(() => { void pullGiDayCounts(); }, 10 * 60_000).unref();
      if (!gi.keyPresent()) return null;
      const wrapped = wrapIntelligenceWithCircuitBreaker(gi);
      if (!wrapped) return null;
      return { provider: wrapped, source: `${GEMINI_INTERNAL_LABEL} (fallback, Gemini 4 Hydrogen)`, servedBy: GEMINI_INTERNAL_LABEL };
    } catch (err) {
      console.warn(`[intelligence] internal Gemini door unavailable: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };
  return tryGeminiInternal;
}

/**
 * The internal-provider fallback candidates. antigravity-cli (like grok-build) NEVER serves
 * internal calls (Google terms clause 6). For such an engine the candidate list widens past
 * enabledFrameworks to every other door on this machine that builds AND holds a sign-in
 * (Justin 2026-12-01 21:02: an antigravity-only agent gets a path for its quick-decision
 * calls through any other route). The internal Gemini door sits after the enabled engines
 * and before the widened doors.
 */
export async function internalFallbackPlan(
  input: Omit<Parameters<typeof import('../core/internalProviderGap.js').internalFallbackCandidates>[0], 'preference'>,
  d: { config: InstarConfig; L: AgyServerLate },
) {
  const { config, L } = d;
  const { internalFallbackCandidates, widenedFallbackLoginPresent } = await import('../core/internalProviderGap.js');
  const { INTERNAL_FRAMEWORK_PREFERENCE: fallbackPreference } = await import('../core/internalFrameworkDefault.js');
  const { hasUsableInternalLogin: fallbackHasLogin } = await import('../core/frameworkLoginPresence.js');
  const candidates = internalFallbackCandidates({ ...input, preference: fallbackPreference });
  const tryGeminiInternal = await makeGeminiInternalDoor({ config, framework: input.framework, L });
  return {
    candidates,
    tryGeminiInternal,
    widenedLoginMissing: (candidate: (typeof candidates)[number]['framework']): boolean =>
      !(fallbackHasLogin(candidate) && widenedFallbackLoginPresent(candidate)),
    /**
     * A8 (D20): the pi model for a candidate (undefined for every other door). A widened pi
     * door on an Antigravity-primary agent runs only on the pinned model
     * agyOnlyInternalModelPin allows; null = pi is not used.
     */
    piModelPin: async (candidate: string, widened: boolean): Promise<string | undefined | null> => {
      if (candidate !== PI_CLI_FRAMEWORK) return undefined;
      const configured: string | undefined = config.sessions?.frameworkDefaultModels?.[PI_CLI_FRAMEWORK] || undefined;
      if (!(widened && input.framework === ANTIGRAVITY_CLI_FRAMEWORK)) return configured;
      const { agyOnlyInternalModelPin } = await import('../providers/adapters/antigravity-cli/internalProviderRoutes.js');
      return agyOnlyInternalModelPin('pi', configured ?? null);
    },
  };
}

/** Records which door serves internal calls (for /capabilities); returns whether the Jev key is held. */
export async function recordInternalProviderState(d: {
  config: InstarConfig;
  framework: string;
  available: boolean;
  source: string;
  servedBy: string | undefined;
}): Promise<boolean> {
  const { config } = d;
  // Jev (TypeSafe) answers the Jev-first yes/no points whenever the vault
  // holds its key; it also decides the agent's next step when no door serves.
  // Existence only — the value is never kept or logged here.
  const internalJevKeyPresent = await (async () => {
    try {
      const { SecretStore: GapSecretStore } = await import('../core/SecretStore.js');
      const v = new GapSecretStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey }).get('typesafe_api_key');
      return typeof v === 'string' && v.length > 0;
    } catch {
      return false; // @silent-fallback-ok — an unreadable vault reports "no Jev key"
    }
  })();
  // The internal Gemini door's own key (never the pay-per-use key). Existence only.
  const internalGeminiKeyPresent = await (async () => {
    try {
      const { SecretStore: GapGeminiStore } = await import('../core/SecretStore.js');
      const { GEMINI_INTERNAL_SECRET_NAME: gapGeminiName } = await import('../providers/gemini-internal/GeminiInternalProvider.js');
      const v = new GapGeminiStore({ stateDir: config.stateDir, forceFileKey: config.secrets?.forceFileKey }).get(gapGeminiName);
      return typeof v === 'string' && v.length > 0;
    } catch {
      return false; // @silent-fallback-ok — an unreadable vault reports "no internal Gemini key"
    }
  })();
  try {
    const { recordInternalIntelligenceState } = await import('../core/internalProviderGap.js');
    recordInternalIntelligenceState({
      framework: d.framework,
      available: d.available,
      source: d.source,
      ...(d.servedBy ? { servedBy: d.servedBy } : {}),
      // Jev (TypeSafe) answers the Jev-first yes/no points whenever the vault
      // holds its key; reported so the owner sees that door too. Existence only.
      jevKeyPresent: internalJevKeyPresent,
      geminiInternalKeyPresent: internalGeminiKeyPresent,
      // D49: a registered browser profile for a Google account lets the agent make the free key itself.
      googleBrowserProfile: await (async () => {
        try {
          const { PlaywrightProfileRegistry: GapProfiles } = await import('../core/PlaywrightProfileRegistry.js');
          return new GapProfiles({ stateDir: config.stateDir, projectDir: config.projectDir, listVaultNames: () => [] }).resolve('google').profile != null;
        } catch { return false; /* @silent-fallback-ok — unreadable registry reports "no Google profile" */ }
      })(),
    });
  } catch (err) {
    // @silent-fallback-ok — the state only feeds /capabilities; the notice below still fires.
    console.warn(`[intelligence] could not record internal provider state: ${err instanceof Error ? err.message : String(err)}`);
  }
  return internalJevKeyPresent;
}

/** Account placement, the notice outbox and the SessionManager seams for Antigravity sessions and jobs. */
export async function wireAgySessionPlacement(d: {
  config: InstarConfig;
  sessionManager: SessionManager;
  subscriptionPool: SubscriptionPool;
  telegram: TelegramAdapter | undefined;
  state: StateManager;
  liveConfig: LiveConfig;
  L: AgyServerLate;
  /** The operator's placement exclusion gate (accountPlacementExclusions.ts); absent = none. */
  placementExcluded?: (accountId: string) => boolean;
}): Promise<void> {
  const { config, sessionManager, subscriptionPool, telegram, state, liveConfig, L } = d;
  const placementExcluded = d.placementExcluded ?? (() => false);
  // antigravity-cli headless jobs (antigravity parity): quota-aware account placement
  // with failover. The gate is process-wide, so a wall a job hits also moves the next
  // session or review off that account. Round-6 D8: a fallback is only a framework the
  // agent EXPLICITLY enables that is installed and signed in; none ⇒ the thresholds give
  // way to the wall, and a fully walled agent waits (never runs an unlisted Claude).
  {
    const { decideAgyPlacement, makeAgyFallbackReady, resolveAgyFallback } = await import('../providers/adapters/antigravity-cli/placement.js');
    const { antigravityQuotaGate } = await import('../providers/adapters/antigravity-cli/quotaFailover.js');
    const { detectCodexPath: detectCodexPathForAgy } = await import('../core/Config.js');
    const agyFallbackReady = makeAgyFallbackReady({
      binaryPath: (fw) => config.sessions?.frameworkBinaryPaths?.[fw]
        ?? (fw === CLAUDE_CODE_FRAMEWORK ? detectClaudePath() : detectCodexPathForAgy()),
      // A framework whose only signed-in accounts are listed in the placement exclusion record is not ready.
      accounts: () => subscriptionPool.list().filter((a) => !placementExcluded(a.id)),
      defaultLoginPresent: (fw) => {
        if (fw === CODEX_CLI_FRAMEWORK) {
          return fs.existsSync(path.join(process.env['CODEX_HOME'] || path.join(os.homedir(), '.codex'), 'auth.json'));
        }
        // Claude's default login: the credentials file, or (macOS keychain logins) the
        // signed-in account recorded in ~/.claude.json. Existence/marker only, never a secret.
        const dir = process.env['CLAUDE_CONFIG_DIR'] || path.join(os.homedir(), '.claude');
        if (fs.existsSync(path.join(dir, '.credentials.json'))) return true;
        try {
          return /"oauthAccount"\s*:\s*\{/.test(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'));
        } catch { return false; /* @silent-fallback-ok — no marker: not signed in */ }
      },
    });
    const {
      planAgyInteractiveSession, splitAgyRowsByWorkLogin, agyEarliestResetMs,
    } = await import('../providers/adapters/antigravity-cli/transport/agySessionPlacement.js');
    const { agyHomeIsSignedIn, agyHomeForPurpose: agyHomeForPurposeAtBoot, resolveAgyHome: resolveAgyHomeAtBoot } = await import('../providers/adapters/antigravity-cli/config.js');
    const { DegradationReporter: AgyDegradationReporter } = await import('../monitoring/DegradationReporter.js');
    // D1: an account whose WORK home has no login is signed in by the agent (repair
    // signal, never a Needs-you item); the run is refused for that account meanwhile.
    const agyWorkHomeSelfHeal = (accountId: string | null, workHome: string): void => {
      AgyDegradationReporter.getInstance().report({
        feature: 'antigravity.work-home-not-signed-in',
        primary: 'every Antigravity account can run sessions and jobs',
        fallback: 'work goes to the other Antigravity accounts until this one is signed in',
        reason: `${accountId ?? 'default home'}: the work home has no login (${path.basename(path.dirname(workHome))})`,
        impact: 'One Antigravity account is not used for sessions and jobs until the agent signs it in.',
      });
    };
    const { confirmAgyChosenPlacement } = await import('../providers/adapters/antigravity-cli/placement.js');
    const agyAdmissionAtBoot = await import('../providers/adapters/antigravity-cli/admission.js');
    const { confirmAgyChosenIdentity } = agyAdmissionAtBoot;
    const { resolveAgyBinaryPath: resolveAgyBinaryPathAtBoot } = await import('../providers/adapters/antigravity-cli/config.js');
    const agyLaunchPath = (): string | null => resolveAgyBinaryPathAtBoot(config.sessions?.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]);
    // requests-C §2: the chosen candidate's identity is confirmed before launch; a refused
    // account is excluded (its reservation released) and placement runs again.
    const agyConfirmChosen = (lane: 'session' | 'job') => (c: { accountId: string | null; configHome: string | null }) => {
      const row = c.accountId ? subscriptionPool.get(c.accountId) : null;
      return confirmAgyChosenIdentity({
        bin: agyLaunchPath() ?? 'agy',
        account: row ? { id: row.id, email: row.email ?? null, configHome: row.configHome ?? null } : null,
        lane,
      });
    };
    sessionManager.setAntigravityPlacementResolver((lane, run) => confirmAgyChosenPlacement({
      gate: antigravityQuotaGate(),
      chosen: (d) => (d.kind === 'antigravity' ? { accountId: d.accountId, reservationId: d.reservationId, configHome: d.configHome } : null),
      confirm: agyConfirmChosen('job'),
      log: (line) => console.warn(line),
      place: (exclude, excludeDefaultHome) => {
      const nowMs = Date.now();
      const all = subscriptionPool.list();
      const agyRows = all.filter((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK && !exclude.has(a.id) && !placementExcluded(a.id));
      const split = splitAgyRowsByWorkLogin(agyRows, agyHomeIsSignedIn, agyWorkHomeSelfHeal);
      const gate = antigravityQuotaGate();
      // B's job path reads `earliestResetMs` on a fallback with no framework (catchUpPolicy).
      const withReset = (d: import('../providers/adapters/antigravity-cli/placement.js').AgyPlacementDecision): import('../providers/adapters/antigravity-cli/placement.js').AgyPlacementDecision => {
        if (d.kind !== 'fallback') return d;
        const earliestResetMs = d.earliestRoomAtMs ?? agyEarliestResetMs(gate, agyRows.map((a) => a.id), nowMs, run?.model ?? null);
        return Object.assign({}, d, { earliestResetMs });
      };
      // Every Antigravity row is listed in the placement exclusion record: refuse Antigravity rather
      // than letting the planner read "no pool" and launch on the default work home (often a listed slot).
      const listedAgy = all.filter((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK && !exclude.has(a.id) && placementExcluded(a.id)).map((a) => a.id);
      if (agyRows.length === 0 && listedAgy.length > 0) {
        return withReset({
          kind: 'fallback' as const,
          framework: resolveAgyFallback({
            ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}),
            fallbackReady: agyFallbackReady,
          }),
          reasons: listedAgy.map((id) => `${id}=placement-excluded`).join(', '),
          earliestRoomAtMs: null,
        });
      }
      if (agyRows.length > 0 && split.usableRows.length === 0) {
        // Every row's work home lacks a login: refuse the rows (never fall to the default home).
        return withReset({
          kind: 'fallback' as const,
          framework: resolveAgyFallback({
            ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}),
            fallbackReady: agyFallbackReady,
          }),
          reasons: split.notSignedIn.map((id) => `${id}=antigravity-work-home-not-signed-in`).join(', '),
          earliestRoomAtMs: null,
        });
      }
      return withReset(decideAgyPlacement({
        accounts: [...all.filter((a) => a.framework !== ANTIGRAVITY_CLI_FRAMEWORK && !placementExcluded(a.id)), ...split.usableRows],
        lane,
        model: run?.model ?? null,
        ...(run?.deadlineMs !== undefined ? { deadlineMs: run.deadlineMs } : {}),
        nowMs,
        gate,
        ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}),
        fallbackReady: agyFallbackReady,
        ...(run?.work ? { work: run.work } : {}),
        ...(exclude.size ? { exclude } : {}),
        ...(excludeDefaultHome ? { excludeDefaultHome } : {}),
      }));
      },
    }));

    // Interactive topic sessions place through the same gate. The session's model
    // picks the quota group; the reservation covers one hour and is renewed hourly
    // while the pane lives (D10). D47: the lane comes from SessionManager ('session'
    // only for a server-confirmed owner topic session started by an owner message).
    const { agyExplicitFallback, agySwapTargetRow, AGY_SWAP_TARGET_NOT_IN_POOL } = await import('../providers/adapters/antigravity-cli/transport/agySessionPlacement.js');
    sessionManager.setAntigravitySessionPlanner(({ bin, cwd, model, lane, work, swapTarget }) => confirmAgyChosenPlacement({
      gate: antigravityQuotaGate(),
      chosen: (p) => (p.kind === 'antigravity' ? { accountId: p.accountId, reservationId: p.reservationId, configHome: null } : null),
      confirm: agyConfirmChosen(lane === 'session' ? 'session' : 'job'),
      log: (line) => console.warn(line),
      place: (exclude, excludeDefaultHome) => {
        // Round 2: an explicit swap home plans on THAT row only (gates, quota gate, reservation);
        // a home with no pool row is refused, never launched on the bare home.
        let swapRow: ReturnType<typeof agySwapTargetRow> = null;
        if (swapTarget) {
          swapRow = agySwapTargetRow(subscriptionPool.list(), swapTarget);
          if (!swapRow || exclude.has(swapRow.id)) {
            return { kind: 'fallback' as const, framework: null, reasons: swapRow ? `${swapRow.id}=${exclude.get(swapRow.id)}` : AGY_SWAP_TARGET_NOT_IN_POOL, earliestResetMs: null };
          }
        }
        const accounts = swapRow
          ? [swapRow]
          : subscriptionPool.list().filter((a) => !placementExcluded(a.id) && (a.framework !== ANTIGRAVITY_CLI_FRAMEWORK || !exclude.has(a.id)));
        // Every Antigravity row is listed in the placement exclusion record: no Antigravity candidate,
        // never the default work home (the planner would read an empty pool as "use the default home").
        const listedAgy = swapRow ? [] : subscriptionPool.list().filter((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK && !exclude.has(a.id) && placementExcluded(a.id)).map((a) => a.id);
        if (listedAgy.length > 0 && !accounts.some((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK)) {
          return {
            kind: 'fallback' as const,
            framework: agyExplicitFallback({ ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}), fallbackUsable: agyFallbackReady }),
            reasons: listedAgy.map((id) => `${id}=placement-excluded`).join(', '),
            earliestResetMs: null,
          };
        }
        // The default home (no pool row) refused its identity check: no Antigravity candidate is left.
        if (excludeDefaultHome && !accounts.some((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK)) {
          return {
            kind: 'fallback' as const,
            framework: agyExplicitFallback({ ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}), fallbackUsable: agyFallbackReady }),
            reasons: `antigravity-cli:default-home=${excludeDefaultHome}`,
            earliestResetMs: null,
          };
        }
        return planAgyInteractiveSession({
          accounts,
          agentId: config.projectName,
          nowMs: Date.now(),
          launch: { bin, cwd, ...(model ? { model } : {}) },
          model: model ?? null,
          gate: antigravityQuotaGate(),
          ...(config.enabledFrameworks ? { enabledFrameworks: config.enabledFrameworks } : {}),
          fallbackUsable: agyFallbackReady,
          onWorkHomeNotSignedIn: agyWorkHomeSelfHeal,
          ...(lane ? { lane } : {}),
          ...(work ? { work } : {}),
        });
      },
    }));
    // SessionManager seams (B 2b). Absent ⇒ today's behaviour.
    sessionManager.setAgyAccountLookup((id) => subscriptionPool.get(id) ?? null);
    sessionManager.setAgyWorkHomeSignInHandler(agyWorkHomeSelfHeal);
    // D94: every Antigravity notice (capacity wait incl. the D83 engine offer, D90 group
    // switch, D13 lost resume, D15 withdrawn model) goes through the deterministic notice
    // path — never the LLM tone gate — with retries; a failed send stays queued (0600 file).
    const agyWiring = await import('../providers/adapters/antigravity-cli/agyServerWiring.js');
    const agyNoticeOutbox = new agyWiring.AgyNoticeOutbox({
      file: path.join(config.stateDir, 'state', 'antigravity-notice-outbox.json'),
      send: async (target, text, key) => {
        if (typeof target.telegramTopicId === 'number') {
          if (!telegram) throw new Error('Telegram is not connected');
          await sendDeterministicTelegramNotice(telegram, 'session-lifecycle', target.telegramTopicId, text);
          return;
        }
        if (target.slackChannelId) {
          const slack = L.slackAdapter();
          if (!slack) throw new Error('Slack is not connected');
          await slack.sendToChannel(target.slackChannelId, text, target.slackThreadTs ? { thread_ts: target.slackThreadTs } : undefined);
          return;
        }
        // Wave 3: an app conversation gets the notice as a server agent message there (with its push).
        if (target.appConversationKey) {
          agyWiring.sendAgyAppNotice(L.appConversationService() as unknown as import('../providers/adapters/antigravity-cli/agyServerWiring.js').AgyAppNoticeSink | null, target.appConversationKey, text, key);
          return;
        }
        // No surface to tell: nothing to retry.
      },
      warn: (line) => console.warn(line),
      // D113: once the wall notice is delivered, the conversation's waiting messages are covered.
      onSent: (target) => {
        try {
          const store = _agyNeverSilentStore;
          if (!store) return;
          const platform = typeof target.telegramTopicId === 'number' ? 'telegram' as const : target.slackChannelId ? 'slack' as const : null;
          if (!platform) return;
          const key = platform === 'telegram' ? String(target.telegramTopicId) : String(target.slackChannelId);
          const ids = store.openFor(platform, key).map((o) => o.id);
          if (ids.length) store.markCovered(ids, 'waiting');
        } catch { /* @silent-fallback-ok — never-silent still tells on its own deadline */ }
      },
    });
    agyNoticeOutbox.start();
    void agyNoticeOutbox.drain().catch(() => undefined); // notices queued before a restart
    _agyOwnerAlert = (text, key) => {
      const topic = state.get<number>('agent-attention-topic') ?? null;
      if (typeof topic !== 'number') { console.warn(`[antigravity] owner alert not sent (no alerts topic): ${text}`); return; }
      void agyNoticeOutbox.enqueue({ telegramTopicId: topic }, text, key).catch(() => undefined); // @silent-fallback-ok — queued and retried
    };
    // P9: Antigravity was the only engine and was turned off with none other on → refuse new
    // work with one alerts-topic notice; never fall back to a default engine.
    {
      const { agyTurnOffGate } = await import('../providers/adapters/antigravity-cli/frameworkPinHold.js');
      sessionManager.setAgyTurnOffCheck(() => agyTurnOffGate(config.stateDir, liveConfig.get<string[] | undefined>('enabledFrameworks', undefined as never) ?? config.enabledFrameworks, (msg) => {
        if (!_agyOwnerAlert) throw new Error('no owner alert path yet');
        _agyOwnerAlert(msg, 'agy-turned-off');
      }));
    }
    sessionManager.setAgyUserNotifier((target, text, dedupeKey) => {
      void agyNoticeOutbox.enqueue(target, text, dedupeKey).catch(() => undefined); // @silent-fallback-ok — kept queued; the outbox logs and retries
    });
    // T3: whose conversation is this? Owner when only the owner can reach the agent or the
    // topic is bound to the owner; a member otherwise; unknown when the team cannot be read.
    sessionManager.setAgyConversationPrincipalResolver((target) => {
      try {
        const { agyConversationPrincipal } = agyAdmissionAtBoot;
        // No reachable-people record (no team wiring) = unknown, never assumed owner.
        const reachablePeople = L.reachablePeople();
        if (!reachablePeople) return 'unknown';
        const lifeline = telegram?.getLifelineTopicId() ?? null;
        return agyConversationPrincipal({
          teamHasOtherMembers: reachablePeople.count() > 1,
          boundPrincipalIsOwner: agyTopicBoundToOwner(target.telegramTopicId, lifeline, telegram?.getOwnerUserId(), L.topicOperatorStore()),
        });
      } catch { return 'unknown'; /* @silent-fallback-ok — unknown = not owner work (the gates refuse owner-only accounts) */ }
    });
    // D106: only the machine holding a conversation's lease replays its held messages
    // (unwired ownership or no mesh id = a single machine = this one).
    sessionManager.setAgyConversationLeaseCheck((target) => {
      const key = typeof target.telegramTopicId === 'number' ? String(target.telegramTopicId) : null;
      if (!key || !_agyConversationOwnerOf || !L.meshSelfId()) return true;
      const owner = _agyConversationOwnerOf(key);
      return owner === null || owner === L.meshSelfId();
    });
    // Wave 3: a replayed app conversation's session takes that conversation's next messages.
    sessionManager.setAgyAppReplayBinder((key, tmux) => {
      const svc = L.appConversationService();
      const alias = svc?.deps.registry.appAliasFor(key) ?? null;
      if (!svc || alias === null) return;
      const title = (svc.liveConversation(key) as { title?: string } | null)?.title;
      svc.channels.register(String(alias), tmux, title);
    });
    // D93: the lifeline topic is the owner session lane.
    sessionManager.setAgyLifelineTopicResolver(() => telegram?.getLifelineTopicId() ?? null);
    // D92: replay held conversations whenever a wall lifts (reset passed, early lift read
    // by the reader, or a peer's wall-lift push). SessionManager also replays on its own tick.
    // A genuine lift (a fresh reading showing room) lets a held conversation skip its replay backoff.
    {
      const qf = await import('../providers/adapters/antigravity-cli/quotaFailover.js');
      const { quotaGroupForModel } = await import('../providers/adapters/antigravity-cli/admission.js');
      sessionManager.setAgyFreshRoomReading((model) => {
        const group = quotaGroupForModel(model);
        return agyFreshRoomAtMs(d.subscriptionPool.list(), Date.now(), qf, (id, now) => qf.antigravityQuotaGate().wallUntil(id, now, group), group);
      });
    }
    _agyOnWallLifted = () => { void sessionManager.onAgyWallLifted().catch((err) => console.warn(`[antigravity] held-message replay failed: ${err instanceof Error ? err.message : String(err)}`)); };
    // D57: Instar's MCP servers in every work home (sidecar-marked entries only). Never throws.
    try {
      const { refreshAgyWorkHomesMcp } = await import('../providers/adapters/antigravity-cli/workHomeMcp.js');
      const homes = [...new Set([
        ...subscriptionPool.list().filter((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK && typeof a.configHome === 'string' && a.configHome)
          .map((a) => agyHomeForPurposeAtBoot(a.configHome as string, 'work')),
        resolveAgyHomeAtBoot(config.projectName, 1, 'work'),
      ])];
      for (const r of refreshAgyWorkHomesMcp({ workHomes: homes, projectDir: config.projectDir })) {
        if (r.state !== 'failed') continue;
        AgyDegradationReporter.getInstance().report({
          feature: 'antigravity.work-home-mcp',
          primary: "Antigravity sessions get Instar's tools",
          fallback: 'that work home runs without them until the next boot or update',
          reason: r.detail ?? 'write failed',
          impact: 'An Antigravity session on one account may lack messaging and browser tools.',
        });
      }
      // engine-guard-hooks-agy-gemini §2.3/§2.6: the pre-tool guard hook in every listed work home,
      // through the per-engine table. Never throws; the spawn path covers any home this misses.
      try {
        const { ENGINE_PRETOOL_GUARDS } = await import('../providers/adapters/engineSessionHooks.js');
        const { resolveGuardNodePath } = await import('../core/engineGuardHooks.js');
        const results = ENGINE_PRETOOL_GUARDS[ANTIGRAVITY_CLI_FRAMEWORK]?.refreshWorkHomes(homes, {
          agentHome: config.projectDir, nodePath: resolveGuardNodePath(),
        }) ?? [];
        for (const r of results) {
          if (r.state !== 'failed') continue;
          AgyDegradationReporter.getInstance().report({
            feature: 'antigravity.work-home-guard-hooks',
            primary: "Antigravity work homes carry Instar's pre-tool guard hook",
            fallback: 'the next spawn in that home writes it, or refuses',
            reason: r.detail ?? 'write failed',
            impact: 'An Antigravity spawn on that account is refused until the hook can be written.',
          });
        }
      } catch (err) {
        console.warn(`[antigravity] work-home guard hook refresh skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    } catch (err) {
      console.warn(`[antigravity] work-home tool setup skipped: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

/** The quota gate and reader, spawn gates, credit verification and watch, key boot, and rollback hooks. */
export async function wireAgyQuotaGate(d: {
  config: InstarConfig;
  sessionManager: SessionManager;
  subscriptionPool: SubscriptionPool;
  telegram: TelegramAdapter | undefined;
  replicatedRecordEmitter: import('../core/ReplicatedRecordEmitter.js').ReplicatedRecordEmitter | undefined;
  replicatedPeerStreamReader: import('../core/ReplicatedPeerStreamReader.js').ReplicatedPeerStreamReader | undefined;
  droppedOriginRegistry: DroppedOriginRegistry;
  leaseCoordinatorRef: LeaseCoordinator | undefined;
  updateChecker: UpdateChecker;
  autoUpdater: AutoUpdater;
  L: AgyServerLate;
}): Promise<void> {
  const {
    config, sessionManager, subscriptionPool, telegram, replicatedRecordEmitter, replicatedPeerStreamReader,
    droppedOriginRegistry, leaseCoordinatorRef, updateChecker, autoUpdater, L,
  } = d;
  // Antigravity quota gate + reader (antigravity parity; round-6 D3/D6/D7/D9/F4/F6).
  // The reader reads each antigravity-cli account's own "Models & Usage" page in its own
  // browser profile every 45 minutes. It runs ONLY when enabledFrameworks includes
  // antigravity-cli (F4: pool rows alone never start it).
  // B3: until the real spawn-gate config is installed the gates refuse every Antigravity
  // spawn (armed at boot); a failure anywhere before it leaves them refusing, never open.
  let agySpawnGatesConfigured = false;
  try {
    const { AGY_POOL_FRAMEWORK, antigravityQuotaGate, configureAntigravityQuotaGate, quotaStatePathForHome } = await import('../providers/adapters/antigravity-cli/quotaFailover.js');
    const { activeCapabilityRegistryReceiver, agyReadyMachinesFromReceiver } = await import('../core/CapabilityRegistry.js');
    const agyEnabled = (config.enabledFrameworks ?? []).includes(AGY_POOL_FRAMEWORK as never);
    // Cross-machine state (D3): every peer's published view of each account (reading, wall,
    // outstanding reservations, profile holder), pulled every 10 minutes, matched by email.
    const { AntigravityPeerReadings, setActiveAntigravityPeerReadings } = await import('../providers/adapters/antigravity-cli/peerReadings.js');
    // D66: the ONE agent-wide reserve, replicated through this same pull (set with a reason).
    const { AgyAgentReserveStore, setActiveAgyAgentReserveStore } = await import('../providers/adapters/antigravity-cli/agentReserve.js');
    const agyReserveStore = new AgyAgentReserveStore({ stateDir: config.stateDir, log: (m) => console.log(m), selfMachineId: () => L.meshSelfId() });
    setActiveAgyAgentReserveStore(agyReserveStore);
    // D114 (requests-B §22): the agent-wide settings record replicates to every machine;
    // config.json values seed it once (only when no local or peer record exists).
    {
      const { agyReserveReplicationSeams } = await import('../providers/adapters/antigravity-cli/agentReserve.js');
      agyReserveStore.setReplication(agyReserveReplicationSeams({
        emitter: replicatedRecordEmitter ?? null,
        peerStreams: (replicatedPeerStreamReader ?? null) as never,
        droppedOrigins: () => droppedOriginRegistry.droppedOrigins('antigravitySettings'),
      }));
      agyReserveStore.seedFromConfig((config as { antigravity?: unknown }).antigravity as never, Date.now());
    }
    // D67: a peer's canary pass for the same key is imported (helper C's rules), so this
    // machine does not spend its own canary on a binary a peer already proved.
    const agyImportPeerCanary = async (records: import('../providers/adapters/antigravity-cli/peerReadings.js').AgyPeerCanaryRecord[], machineId: string): Promise<void> => {
      const { importPeerCanaryPass, canaryRecordFromRoute, currentCanaryKey, currentAgyReviewArgvHash } = await import('../providers/adapters/antigravity-cli/reviewCanary.js');
      const { agyMachineStateDir, readAgyAcceptedBinary } = await import('../providers/adapters/antigravity-cli/admission.js');
      const machineDir = agyMachineStateDir(config.projectName);
      const key = currentCanaryKey({ cdHash: readAgyAcceptedBinary(machineDir)?.cdHash ?? null, argvHash: currentAgyReviewArgvHash() });
      for (const r of records) {
        if (importPeerCanaryPass(machineDir, machineId, canaryRecordFromRoute(r), key)) {
          console.log(`[antigravity] review canary pass reused from ${machineId} (agy ${r.agyVersion})`);
        }
      }
    };
    const agyCreditMod = await import('../providers/adapters/antigravity-cli/creditVerification.js');
    const agyPeerReadings = new AntigravityPeerReadings({
      onPeerReserve: (raw) => { agyReserveStore.mergePeer(raw); },
      onPeerCanaryRecords: (records, machineId) => agyImportPeerCanary(records, machineId).catch(() => undefined),
      // D117/P24: a peer's credit-override verification records, imported only from a pool
      // member reached over the verified mesh (a bare last-known URL is not identity-verified).
      onPeerCreditVerification: (records, machineId) => {
        void import('../providers/adapters/antigravity-cli/admission.js').then((m) => {
          const viaMesh = (L.resolvePeerUrls()?.() ?? []).some((p) => p.machineId === machineId);
          const poolMember = (L.listPoolMachines()?.() ?? []).some((p) => p.machineId === machineId);
          m.importPeerAgyCreditVerification({ machineDir: m.agyMachineStateDir(config.projectName), peer: { machineId, identityVerified: viaMesh, poolMember }, records: records as never });
        }).catch(() => undefined);
      },
      // Should-fix 3: a peer's grant runs + today's discretionary spend, kept only from a
      // pool member reached over the verified mesh.
      onPeerGrantShare: (raw, machineId) => {
        const viaMesh = (L.resolvePeerUrls()?.() ?? []).some((p) => p.machineId === machineId);
        const poolMember = (L.listPoolMachines()?.() ?? []).some((p) => p.machineId === machineId);
        if (!viaMesh || !poolMember) return;
        const share = agyCreditMod.parseCreditGrantShare(raw);
        if (share) agyPeerGrantShares.set(machineId, { share, atMs: Date.now() });
      },
      // D92: a peer's wall lifted ⇒ replay held conversations.
      onPeerWallLifted: () => { _agyOnWallLifted?.(); },
      peers: () => agyPeerTargetsFor(L, config),
      fetchImpl: agyNoRedirectFetch(fetch as unknown as ConstructorParameters<typeof AntigravityPeerReadings>[0]['fetchImpl']),
      postImpl: (url, init) => fetch(url, { method: 'POST', headers: init.headers, body: init.body, signal: init.signal, redirect: 'manual' }),
      authToken: config.authToken ?? '',
      logger: { warn: (m) => console.warn(m) },
    });
    setActiveAntigravityPeerReadings(agyPeerReadings);
    // D7: thresholds from config `antigravity.admission` (defaults 20 % five-hour, 15 % weekly).
    const agyAdmissionCfg = (config as unknown as { antigravity?: { admission?: { minFiveHourPct?: unknown; minWeeklyPct?: unknown } } }).antigravity?.admission;
    const agyPct = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined);
    const agyMinFive = agyPct(agyAdmissionCfg?.minFiveHourPct);
    const agyMinWeek = agyPct(agyAdmissionCfg?.minWeeklyPct);
    // The process-wide admission gate: walls + reservations persist in each account's
    // `<slot>/quota-state.json` (machine-local, spec §3.1), served from memory and re-read
    // only when the file changed (S9). Configured even when the framework is off so a later
    // enablement finds the same state. The measured median (D7) is the gate's own.
    const agyAdmissionForGate = await import('../providers/adapters/antigravity-cli/admission.js');
    const agyConfigForGate = await import('../providers/adapters/antigravity-cli/config.js');
    const agyWiringForGate = await import('../providers/adapters/antigravity-cli/agyServerWiring.js');
    const agyCliSnapshots = new Map<string, import('../core/SubscriptionPool.js').AccountQuotaSnapshot>();
    agyWiringForGate.setActiveAgyCliSnapshots(agyCliSnapshots);
    // D91 (requests-B §23): a session-log wall is pushed to peers only when the CLI /usage
    // corroborates it (this account's page reading, this machine's CLI reading, peers' CLI readings).
    {
      const { agyCliUsageShowsExhausted } = await import('../providers/adapters/antigravity-cli/transport/agySessionPlacement.js');
      sessionManager.setAgyCliCorroborator((accountId, group, nowMs) => {
        if (!accountId) return false;
        const account = subscriptionPool.get(accountId);
        const peers = account?.email ? agyPeerReadings.states(account.email).map((p) => p.cliSnapshot ?? null) : [];
        return agyCliUsageShowsExhausted({ candidates: [account?.lastQuota ?? null, agyCliSnapshots.get(accountId) ?? null, ...peers], group, nowMs });
      });
    }
    configureAntigravityQuotaGate({
      stateFileFor: (accountId) => {
        const home = subscriptionPool.get(accountId)?.configHome;
        return home ? quotaStatePathForHome(home) : null;
      },
      ...(agyMinFive !== undefined || agyMinWeek !== undefined
        ? { thresholds: { ...(agyMinFive !== undefined ? { minFiveHourPct: agyMinFive } : {}), ...(agyMinWeek !== undefined ? { minWeeklyPct: agyMinWeek } : {}) } }
        : {}),
      peerStates: (account) => agyPeerReadings.states(account.email),
      // D82/D115 (requests-B §24): the capability registry's ready-machine count, when it
      // answers; the gate keeps the larger of it and the interim peer count.
      agyReadyMachines: (account) => {
        const receiver = activeCapabilityRegistryReceiver();
        if (!receiver || !account.email) return null;
        const ids = [...new Set([...(L.listPoolMachines()?.() ?? []).map((m) => m.machineId), ...((id) => (id ? [id] : []))(L.meshSelfId())])];
        return agyReadyMachinesFromReceiver(receiver, ids, account.email, Date.now());
      },
      // D45/D63: this machine's CLI /usage readings (identity-stamped) join the candidates.
      peerReadings: (accountId) => { const snap = agyCliSnapshots.get(accountId); return snap ? [snap] : []; },
      // D88: the account's last credit balance (work home; existence-only reads, no token).
      creditBalance: (account) => (typeof account.configHome === 'string' && account.configHome
        ? agyAdmissionForGate.agyLastCredits(agyConfigForGate.agyHomeForPurpose(account.configHome, 'work'))
        : null),
      // D92: an early lift replays held conversations.
      onWallLifted: () => { _agyOnWallLifted?.(); },
      // D105: run intervals are kept back to the oldest holder's last balance read (≤ 7 days).
      oldestBalanceReadMs: (accountId) => {
        const a = subscriptionPool.get(accountId);
        if (!a) return null;
        return agyWiringForGate.agyOldestBalanceReadMs(agyWiringForGate.agyLocalBalanceReadAtMs(a), agyPeerReadings.states(a.email));
      },
      selfMachineId: () => L.meshSelfId(),
      agentReserve: () => agyReserveStore.values(),
      // Clamps (reserve above 50 %, an oversized peer reservation sum): one repair record each.
      onRepair: (kind, detail) => {
        DegradationReporter.getInstance().report({
          feature: `antigravity.${kind}`,
          primary: 'Antigravity admission uses sane reserve and reservation numbers',
          fallback: 'the value was clamped',
          reason: detail,
          impact: 'Admission keeps working with the clamped value.',
        });
      },
      // P10: six refused renewals in a row on one session: signal only, the pane keeps running.
      onOverReserveAlert: (accountId, reservationId, refusals) => {
        DegradationReporter.getInstance().report({
          feature: 'antigravity.session-over-reserve',
          primary: "an Antigravity conversation stays within the account's reserve",
          fallback: 'the conversation keeps running; its use is booked over the reserve',
          reason: `${accountId}: session ${reservationId} renewed over the reserve ${refusals} hours in a row`,
          impact: 'Jobs and reviews on this account may fall back more often until the conversation ends.',
        });
      },
      // D37: a wall set here is pushed to peers at once (best effort; reservations stay pull-only).
      // D91: a wall read only from a session's own log is pushed only when corroborated.
      onWallSet: (accountId, _group, _wall, info) => {
        if (!agyEnabled || !info.pushable) return;
        void agyPeerReadings.pushWall(subscriptionPool.get(accountId)?.email ?? null);
      },
      // D45: a suspect page reading asks for a CLI /usage cross-check. The CLI reading
      // writes the pool row with source `antigravity-cli-usage`, which the gate compares.
      // D63: a suspect reading is refreshed by CLI /usage only on the elected reader, once
      // per cadence per account (the reader decides and dedupes; its tick also asks).
      onSuspect: (accountId) => {
        void import('../providers/adapters/antigravity-cli/quotaReader.js')
          .then((m) => { m.getActiveAntigravityQuotaReader()?.requestSuspectCheck(accountId); })
          .catch(() => undefined);
      },
      // P9 / D47: a live pane whose hourly re-admission is refused keeps running; booked over-reserve.
      onRenewRefused: (accountId, reservationId, reason) => {
        console.log(`[antigravity-quota] ${accountId}: session reservation ${reservationId} renewed over the reserve (${reason}); the conversation continues`);
      },
      // D9: the flapping brake books ONE repair-queue record (agent-fixable, never Needs-you).
      onFlapping: (accountId, detail) => {
        DegradationReporter.getInstance().report({
          feature: 'antigravity.quota-wall-flapping',
          primary: 'An Antigravity quota wall lifts early when a later usage-page reading shows room',
          fallback: 'Walls on this account hold until their reset; no early lifts',
          reason: detail,
          impact: `Antigravity work on ${accountId} waits for each wall's reset (or fails over) instead of retrying on page readings.`,
        });
      },
    });

    // requests-C §4: the Antigravity spawn gates with their real repair actions. Installed
    // unconditionally — without this call the gates admit everything (a wiring test pins it).
    const agyMachineDir = agyAdmissionForGate.agyMachineStateDir(config.projectName);
    const agyLaunchForGates = () => agyConfigForGate.resolveAgyBinaryPath(config.sessions?.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]);
    const agyCanary = await import('../providers/adapters/antigravity-cli/canaryAtBoot.js');
    const agyCanaryInput = (): import('../providers/adapters/antigravity-cli/canaryAtBoot.js').CanaryAtBootInput => ({
      agentId: config.projectName,
      accounts: subscriptionPool.list(),
      gate: antigravityQuotaGate(),
      machineDir: agyMachineDir,
      ...((id) => (id ? { machineId: id } : {}))(L.meshSelfId()),
      ...((p) => (p ? { agyPath: p } : {}))(config.sessions?.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]),
    });
    _agyCanaryPool = () => ({
      accounts: subscriptionPool.list(),
      gate: antigravityQuotaGate(),
      machineDir: agyMachineDir,
      ...((id) => (id ? { machineId: id } : {}))(L.meshSelfId()),
    });
    const agyRepairReport = (item: { home: string; accountId: string; detail: string }) => DegradationReporter.getInstance().report({
      feature: 'antigravity.home-repair',
      primary: 'every Antigravity home is signed in as its recorded account',
      fallback: 'work goes to the other Antigravity accounts meanwhile',
      reason: `${item.accountId}: ${item.detail}`,
      impact: 'One Antigravity account is not used until the agent finishes its repair.',
    });
    const { PlaywrightProfileRegistry: AgyRepairProfiles } = await import('../core/PlaywrightProfileRegistry.js');
    const agyRepairProfiles = new AgyRepairProfiles({ stateDir: config.stateDir, projectDir: config.projectDir, listVaultNames: () => [] });
    const agyRepairActions = agyWiringForGate.makeAgyRepairActions({
      signIn: agyWiringForGate.makeAgyRecordedIdentitySignIn({
        launchPath: agyLaunchForGates,
        profileFor: (email) => {
          const r = agyRepairProfiles.resolve('google', email);
          return r.profile ? { profileId: r.profile.id, userDataDir: r.profile.userDataDir } : null;
        },
        browserScriptsDir: path.join(config.stateDir, 'scripts', 'browser'),
        listAccounts: () => subscriptionPool.list(),
        // D52: only a physical step (phone tap, passkey, CAPTCHA) reaches the owner, as one action.
        raiseOwnerItem: (item) => L.meshAttentionRaise()?.({ id: item.key, title: item.title, body: item.url ? `${item.action}: ${item.url}` : item.action, priority: 'high', sourceContext: 'antigravity-signin' }),
        repair: agyRepairReport,
        log: (m) => console.log(m),
      }),
      upgradeThenCanary: async () => {
        const bin = agyLaunchForGates();
        if (!bin) throw new Error('agy is not installed');
        const up = await agyCanary.runAgyUpgradeStep({
          launchPath: bin, machineDir: agyMachineDir, machineId: L.meshSelfId() ?? os.hostname(),
          homes: agyCanary.agyHomesToVerify(config.projectName, subscriptionPool.list()),
        });
        if (!up.ok) throw new Error(`upgrade step ${up.step}: ${up.detail}`);
        await agyCanary.maybeRunAgyCanaryAtBoot({ ...agyCanaryInput(), upgrade: null });
      },
      rewriteConfig: async (home) => {
        const { writeAgyToollessConfig, refreshAgyWorkHomesMcp } = await import('../providers/adapters/antigravity-cli/workHomeMcp.js');
        const workHomes = new Set([
          ...subscriptionPool.list().filter((a) => a.framework === ANTIGRAVITY_CLI_FRAMEWORK && typeof a.configHome === 'string' && a.configHome)
            .map((a) => agyConfigForGate.agyHomeForPurpose(a.configHome as string, 'work')),
          agyConfigForGate.resolveAgyHome(config.projectName, 1, 'work'),
        ]);
        if (workHomes.has(home)) { refreshAgyWorkHomesMcp({ workHomes: [home], projectDir: config.projectDir }); return; }
        // A review home: Instar's toolless config, then the manifest (writeAgyToollessConfig records it).
        await writeAgyToollessConfig(home);
      },
      // B1 (reviewer): the closure repair never runs agy itself. It clears only on its own
      // evidence (a logged reason at a 0 balance, or a later exhaustion with no drop); a run
      // needs authority, a hold, the spend ledger and the wall, so it goes to the credit
      // verification coordinator, whose verified run reopens the account.
      verifyCreditClosure: async (e) => {
        const bin = agyLaunchForGates();
        if (!bin) throw new Error('agy is not installed');
        const { probeAgyCredits } = await import('../providers/adapters/antigravity-cli/policy.js');
        const r = await agyAdmissionForGate.verifyAgyCreditClosure({
          home: e.home,
          readCredits: () => probeAgyCredits(bin, e.home),
          log: (m) => console.log(m),
        });
        // Only a closure that still needs a run goes to the coordinator (no closure: nothing to do).
        if (r.needsVerificationRun) {
          agyCreditCoordinatorRef?.onNeeded({ accountId: e.accountId, home: e.home, expectedEmail: e.expectedEmail ?? null, basis: 'positive', mode: 'headless', reopenClosure: true });
        }
      },
      warn: (m) => console.warn(m),
    });
    // D117–D120 (requests-C §14): the owner-only credit-override refusal is answered by the
    // verification coordinator — the standing discretionary spend grant (config `spend`) or
    // one Face ID card per agy version; the run happens only at the quota wall, held on every
    // machine that holds the account, and is booked in the discretionary spend ledger.
    const _meteredLedgerMod = await import('../core/MeteredSpendLedger.js').catch(() => null);
    // The holder handshake reads ONE selection per handshake: the machines it asks, and
    // the machines it counts but cannot ask (a refused address, or a failed discovery read).
    const agyPeerTargets = (): Array<{ machineId: string; url: string }> => agyPeerTargetsFor(L, config);
    const agyHandshakeSelect = () => agyHandshakeSelection(agyPeerSelectionFor(L, config));
    const agyPeerPost = makeAgyPeerPost(config.authToken ?? '');
    const agyAccountFor = (accountId: string | null) => subscriptionPool.list().find((a) => a.framework === AGY_POOL_FRAMEWORK && a.id === accountId) ?? null;
    const agyCreditCoordinator = new agyCreditMod.AgyCreditVerificationCoordinator({
      stateDir: config.stateDir,
      agentId: config.projectName,
      machineDir: agyMachineDir,
      acceptedCdHash: () => agyAdmissionForGate.readAgyAcceptedBinary(agyMachineDir)?.cdHash ?? null,
      // Re-read from disk each time: the owner may set or change the grant without a restart.
      readGrant: () => {
        try { return agyCreditMod.readStandingSpendGrant(JSON.parse(fs.readFileSync(path.join(config.stateDir, 'config.json'), 'utf8'))); }
        catch { return agyCreditMod.readStandingSpendGrant(config); } // @silent-fallback-ok — the in-memory config is the same source
      },
      workBoard: () => (L.workBoardRuntime()?.svc ?? null) as never,
      ownerLine: (text, key) => _agyOwnerAlert?.(text, key),
      wallEvidence: (accountId, nowMs) => {
        const account = agyAccountFor(accountId);
        if (!account) return null;
        const g = antigravityQuotaGate();
        const { reading } = g.readingFor(account, 'gemini', nowMs, true);
        return agyCreditMod.agyWallEvidence(reading as never, g.effectiveWall(account, 'gemini', nowMs), nowMs);
      },
      // D122: the direct holder handshake (helper C's run side), through the peer post above.
      ackFns: (await import('../providers/adapters/antigravity-cli/creditVerificationHoldRoute.js')).makeAgyHolderAckFns({
        selfMachineId: L.meshSelfId() ?? os.hostname(),
        peers: agyPeerTargets,
        select: agyHandshakeSelect,
        post: agyPeerPost,
        accountEmail: (id) => agyAccountFor(id)?.email ?? null,
      }),
      // Should-fix 2: gate reservations AND live agy sessions/jobs SessionManager runs on it.
      localLiveRuns: (accountId) => (accountId ? agyLocalLiveRuns(accountId, antigravityQuotaGate().liveRunCount(accountId, Date.now()), sessionManager) : 1),
      // Should-fix 3: peers' grant runs and today's spend (identity-verified pool members only).
      peerGrantShares: () => agyFreshPeerGrantShares(Date.now()),
      // D121: the account's overflow setting, read from its Antigravity settings page in the
      // account's own browser profile (fails closed to 'unreadable').
      overflowSetting: async (need) => {
        const email = need.email ?? agyAccountFor(need.accountId)?.email ?? null;
        const profile = email ? agyRepairProfiles.resolve('google', email).profile : null;
        if (!profile) return 'unreadable';
        const { NormalChromePagePort: OverflowPagePort, ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN, FileBrowserProfileMutex: OverflowMutex } = await import('../providers/adapters/antigravity-cli/quotaReader.js');
        const release = new OverflowMutex(config.stateDir).tryAcquire(profile.id, 'antigravity-overflow-setting');
        if (!release) return 'unreadable';
        try {
          const text = await new OverflowPagePort({ agentHome: config.projectDir }).readPageText(profile.id, ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN);
          return agyCreditMod.agyOverflowSettingFromPageText(text);
        } catch { return 'unreadable'; } finally { release(); } // @silent-fallback-ok — unreadable means no run
      },
      // D124: the PAYG lane's metered ledger (the money layer's own when it is on; otherwise
      // one on the same files, which the ledger's cross-process lock keeps consistent).
      spendLedger: (() => {
        let own: import('../core/MeteredSpendLedger.js').MeteredSpendLedger | null = null;
        return () => {
          const live = _meteredLedgerMod?.activeMeteredSpendLedger() ?? null;
          if (live) return live;
          if (!own && _meteredLedgerMod) own = new _meteredLedgerMod.MeteredSpendLedger({ stateDir: config.stateDir });
          return own;
        };
      })(),
      readCredits: async (home) => {
        const bin = agyLaunchForGates();
        if (!bin) return null;
        const { readAgyCreditsNearWall } = await import('../providers/adapters/antigravity-cli/policy.js');
        return readAgyCreditsNearWall(bin, home);
      },
      gates: (need, holdId) => {
        // Wave 3: the gates for the refused mode's lane ('session' = interactive), passing the hold id.
        const interactive = need.mode === 'interactive';
        const r = agyAdmissionForGate.runAgySpawnGates({ account: { id: need.accountId, email: need.email, configHome: agyAccountFor(need.accountId)?.configHome ?? null }, lane: interactive ? 'session' : 'job', home: need.home, work: interactive ? { kind: 'conversation', principal: 'owner', sessionConfirmedLive: true } : { kind: 'job' }, verificationHoldId: holdId });
        return r.admit ? { admit: true } : { admit: false, reason: r.reason };
      },
      // D124: ONE turn with the fixed tiny prompt and a 30 s print timeout, in a fresh scratch
      // folder, accept-edits (never the review lane's plan+sandbox mode), paid credits off
      // (the headless launch passes useG1Credits:false).
      runMinimal: async (home, mode) => {
        const bin = agyLaunchForGates();
        if (!bin) return { outcome: 'failed' as const };
        const cwd = agyWiringForGate.agyScratchCwd();
        if (mode === 'interactive') {
          // Wave 3: one turn in a throwaway tmux agy pane (the interactive launch), same prompt and bound.
          const { runAgyInteractiveVerification } = await import('../providers/adapters/antigravity-cli/transport/agyInteractiveVerify.js');
          const { buildAgyEnv } = await import('../providers/adapters/antigravity-cli/policy.js');
          return runAgyInteractiveVerification({
            bin, home, cwd, prompt: agyCreditMod.AGY_VERIFICATION_PROMPT, timeoutSec: agyCreditMod.AGY_VERIFICATION_TIMEOUT_SEC,
            ports: await agyWiringForGate.makeAgyUsagePanePorts({ tmuxPath: config.sessions.tmuxPath }),
            env: buildAgyEnv(process.env, home, 'work'),
          });
        }
        const { runAgyOneShot } = await import('../providers/adapters/antigravity-cli/transport/agyOneShot.js');
        const r = await runAgyOneShot({ bin, home, cwd, prompt: agyCreditMod.AGY_VERIFICATION_PROMPT, mode: 'accept-edits', timeoutSec: agyCreditMod.AGY_VERIFICATION_TIMEOUT_SEC, logFile: path.join(cwd, 'agy-credit-verify.log') });
        return agyCreditMod.verificationOutcomeOf(r as never);
      },
      log: (m) => console.log(m),
    });
    agyCreditCoordinatorRef = agyCreditCoordinator;
    if (agyEnabled) agyCreditCoordinator.start();
    // B3: the spawn gates in their own try, before the credit watch and the reader. A failure
    // installs the refuse-all config (never "not configured", which admits everything).
    try {
      agyAdmissionForGate.configureAgySpawnGates(await agyWiringForGate.buildAgySpawnGatesConfig({
        agentId: config.projectName,
        machineDir: agyMachineDir,
        launchPath: agyLaunchForGates,
        gate: antigravityQuotaGate,
        listAccounts: () => subscriptionPool.list(),
        repairActions: agyRepairActions,
        ownerCreditVerificationNeeded: (e) => agyCreditCoordinator.onNeeded(e),
        log: (m) => console.log(m),
      }));
      agySpawnGatesConfigured = true;
    } catch (err) {
      await refuseAllAgySpawns(`the Antigravity spawn gates could not be configured: ${err instanceof Error ? err.message : String(err)}`);
      agySpawnGatesConfigured = true; // refuse-all is installed; the outer catch must not repeat it
    }
    // D108/D119 (requests-C §13): the credit watch — one /credits read per account per 5 min,
    // only while the balance guard is on and a live session is near the wall; a drop or a
    // 0 → above-0 move stops the account's sessions (now, or at the next turn boundary),
    // with their messages held for the next usable account or the wall's lift.
    if (agyEnabled) {
      const { startAgyCreditWatch, ANTIGRAVITY_SEED_ESTIMATES } = agyAdmissionForGate;
      const stopCreditWatch = startAgyCreditWatch({
        liveSessions: () => sessionManager.listRunningSessions()
          .filter((s) => (s as { framework?: string }).framework === AGY_POOL_FRAMEWORK && !!s.subscriptionAccountId)
          .flatMap((s) => {
            const a = agyAccountFor(s.subscriptionAccountId ?? null);
            // D121: a job session runs headless; its turn-boundary stop checks the headless record.
            const mode = (s as { jobSlug?: string }).jobSlug ? 'headless' as const : 'interactive' as const;
            return a?.configHome ? [{ sessionId: s.id, accountId: a.id, home: agyConfigForGate.agyHomeForPurpose(a.configHome, 'work'), mode }] : [];
          }),
        nearWall: (sess) => {
          const a = agyAccountFor(sess.accountId);
          if (!a) return true;
          const g = antigravityQuotaGate();
          const nowMs = Date.now();
          const { reading } = g.readingFor(a, 'gemini', nowMs, true);
          return agyCreditMod.agyNearWall(reading as never, !!g.effectiveWall(a, 'gemini', nowMs), ANTIGRAVITY_SEED_ESTIMATES.session);
        },
        readCredits: async (home) => {
          const bin = agyLaunchForGates();
          if (!bin) return null;
          const { readAgyCreditsNearWall } = await import('../providers/adapters/antigravity-cli/policy.js');
          return readAgyCreditsNearWall(bin, home);
        },
        stopSession: async (stop) => { await sessionManager.stopAgySessionForCredits(stop.session.sessionId, stop.when, stop.detail); },
        log: (m) => console.log(m),
      });
      process.once('beforeExit', () => stopCreditWatch());
    }
    // D15: agy's own model list (state file + probe in the review home; D24-gated inside).
    {
      const { configureAgyModelSnapshot, makeAgyModelProbe } = await import('../providers/adapters/antigravity-cli/models.js');
      const bin = agyLaunchForGates();
      configureAgyModelSnapshot({
        file: path.join(config.stateDir, 'state', 'antigravity-models.json'),
        probe: bin ? makeAgyModelProbe(bin, agyConfigForGate.resolveAgyHome(config.projectName, 1, 'review')) : null,
      });
    }
    // D105: this machine's last balance read per account (helper C's credit cache), for the route.
    agyWiringForGate.setAgyBalanceReadTimeSource((account) => {
      if (typeof account.configHome !== 'string' || !account.configHome) return null;
      return agyAdmissionForGate.agyLastCreditReadAtMs(agyConfigForGate.agyHomeForPurpose(account.configHome, 'work'));
    });
    // P14: keep identity verification fresh for accounts used in the last 24 h, paced.
    const agyIdentityRefresher = new agyWiringForGate.AgyIdentityRefresher({
      listAccounts: () => subscriptionPool.list(),
      gate: antigravityQuotaGate,
      refreshDue: (home, email, nowMs) => agyAdmissionForGate.agyIdentityState(home, email, nowMs).state !== 'verified',
      revalidate: async (home, email) => {
        const bin = agyLaunchForGates();
        if (!bin) return;
        const { verifyAgyHomeIdentity } = await import('../providers/adapters/antigravity-cli/policy.js');
        await verifyAgyHomeIdentity(bin, home, email);
      },
      stateDir: config.stateDir,
    });
    if (agyEnabled) agyIdentityRefresher.start();
    // requests-D A4/A9/A11/A12/A14/A20/A21: the internal Gemini key at boot — adopt setup's
    // Google profile, apply setup's consent, the one ask (Face ID card or a typed yes/no in the
    // owner's topic), create the key in a new no-billing AI Studio project through the External
    // Operation gate, record its provenance, and keep its free tier verified (lease holder).
    if (agyEnabled && _giBoot) {
      try {
        const giBoot = _giBoot;
        const { AgyInternalKeyBoot } = await import('../providers/adapters/antigravity-cli/internalKeyBoot.js');
        const { NormalChromeAiStudioPagePort } = await import('../providers/gemini-internal/aiStudioTierReader.js');
        const { FileBrowserProfileMutex: GiProfileMutex } = await import('../providers/adapters/antigravity-cli/quotaReader.js');
        const { getInternalIntelligenceState } = await import('../core/internalProviderGap.js');
        const { DegradationReporter: GiBootReporter } = await import('../monitoring/DegradationReporter.js');
        const askFile = path.join(config.stateDir, 'state', 'agy-internal-key-ask.json');
        const keyBoot = new AgyInternalKeyBoot({
          stateDir: config.stateDir,
          agentId: config.projectName,
          agentHome: config.projectDir,
          records: giBoot.records as never,
          readKey: giBoot.readKey,
          writeKey: giBoot.writeKey,
          state: () => getInternalIntelligenceState(),
          workBoard: () => (L.workBoardRuntime()?.svc ?? null) as never,
          isLeaseHolder: () => (leaseCoordinatorRef ? leaseCoordinatorRef.holdsLease() : true),
          ownerPersonKey: () => L.workBoardLate.ownerPersonKey?.() ?? null,
          ownerUserId: () => telegram?.getLearningOwner?.(),
          askTopicId: () => telegram?.getLifelineTopicId() ?? null,
          topicRows: (topicId) => (telegram?.getTopicHistory(topicId, 50) ?? []) as never,
          registry: agyRepairProfiles as never,
          pages: new NormalChromeAiStudioPagePort({ agentHome: config.projectDir }),
          profileMutex: new GiProfileMutex(config.stateDir),
          evaluateWrite: async (description) => {
            const gate = _extOperationGateRef;
            if (!gate) return 'proceed'; // the owner's recorded approval is the authority
            const d = await gate.evaluate({ service: 'google-ai-studio', mutability: 'write', reversibility: 'reversible', description });
            return d.action === 'proceed' || d.needsPerson ? 'proceed' : 'refuse';
          },
          // D53: a boot card only when setup's wizard did not ask (no setup record of the ask).
          bootCardAllowed: !fs.existsSync(path.join(config.stateDir, 'state', 'agy-internal-key-wizard-answer.json.applied')) || fs.existsSync(askFile),
          ownerLine: (text, key) => _agyOwnerAlert?.(text, key),
          repair: (kind, detail) => GiBootReporter.getInstance().report({
            feature: `gemini-internal.${kind}`,
            primary: 'internal checks use the free Gemini key the owner approved',
            fallback: 'internal checks use the other doors (deterministic floor last)',
            reason: detail,
            impact: 'Some internal checks run on simpler rules until the agent fixes this.',
          }),
          setPaidTierNote: (on) => { if (on) console.warn('[gemini-internal] the key\'s project is on a paid tier; the internal door stays off (D77)'); },
          log: (l) => console.log(pc.dim(`  ${l}`)),
        });
        _giTierVerifier = keyBoot.verifier;
        (await import('../server/routes.js')).setInternalGeminiTierSource({ verify: (t) => keyBoot.verifier.verify(t), last: () => keyBoot.verifier.last() });
        void keyBoot.start().catch((err) => console.warn(`[gemini-internal] key boot failed: ${err instanceof Error ? err.message : String(err)}`));
      } catch (err) {
        console.warn(`[gemini-internal] key boot not wired: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    // D22/D54/D56: at boot, every local Antigravity row has both homes signed in (the agent
    // signs a missing one in as the RECORDED account; backed off per home, state persisted).
    // Follow-me rows from peers are not added here yet (peerRows unwired; see done-A).
    if (agyEnabled) {
      void (async () => {
        const { ensureAgyHomes } = await import('../providers/adapters/antigravity-cli/followMe.js');
        const sweepFile = path.join(config.stateDir, 'state', 'antigravity-home-sweep.json');
        let state: import('../providers/adapters/antigravity-cli/followMe.js').AgyHomeSweepState = {};
        try { state = JSON.parse(fs.readFileSync(sweepFile, 'utf8')); } catch { state = {}; /* @silent-fallback-ok — first sweep */ }
        const signIn = agyRepairActions['antigravity-not-signed-in'];
        const r = await ensureAgyHomes({
          agentId: config.projectName,
          localRows: subscriptionPool.list().filter((a) => a.framework === AGY_POOL_FRAMEWORK && !!a.email)
            .map((a) => ({ id: a.id, email: a.email as string, framework: a.framework, configHome: a.configHome ?? null })),
          enabled: true,
          platform: process.platform,
          homedir: os.homedir(),
          nowMs: Date.now(),
          state,
          isSignedIn: (h) => agyConfigForGate.agyHomeIsSignedIn(h),
          addFollowMeRow: () => { throw new Error('follow-me rows are not added by the boot sweep'); },
          ensureBrowserProfile: async (row) => !!agyRepairProfiles.resolve('google', row.email).profile,
          startSignIn: async (row, home) => {
            if (!signIn) return false;
            await signIn({ reason: 'antigravity-not-signed-in', accountId: row.id, home, detail: 'boot sweep: home not signed in', expectedEmail: row.email } as import('../providers/adapters/antigravity-cli/admission.js').AgyRepairEvent);
            return agyConfigForGate.agyHomeIsSignedIn(home);
          },
          repair: (item) => agyRepairReport({ home: item.key, accountId: item.key, detail: item.detail }),
        });
        try {
          fs.mkdirSync(path.dirname(sweepFile), { recursive: true, mode: 0o700 });
          fs.writeFileSync(sweepFile, JSON.stringify(state) + '\n', { mode: 0o600 });
        } catch { /* @silent-fallback-ok — the back-off restarts from zero */ }
        if (r.started.length) console.log(`[antigravity] boot sweep started sign-in for ${r.started.length} home(s)`);
      })().catch((err) => console.warn(`[antigravity] boot home sweep failed: ${err instanceof Error ? err.message : String(err)}`));
    }
    if (agyEnabled) {
      agyPeerReadings.start();
      // Slot folders (spec §3.1): 0700, and excluded from Time Machine as a whole; checked at
      // every upgrade (= boot of a new release). Attention only if re-excluding fails.
      const { agySlotFolderForHome, ensureAgySlotFolder, ensureSlotBackupExclusion } = await import('../providers/adapters/antigravity-cli/slotFolder.js');
      for (const a of subscriptionPool.list().filter((x) => x.framework === AGY_POOL_FRAMEWORK)) {
        const slotDir = agySlotFolderForHome(a.configHome);
        if (!fs.existsSync(slotDir)) continue; // signed in on another machine
        try { ensureAgySlotFolder(slotDir); } catch (err) { console.warn(`[antigravity] slot folder ${slotDir}: ${err instanceof Error ? err.message : String(err)}`); }
        void ensureSlotBackupExclusion(slotDir, {
          onFailure: (detail) => L.meshAttentionRaise()?.({ id: `antigravity-backup-exclusion:${a.id}`, title: 'An Antigravity sign-in folder is not excluded from Time Machine', body: detail, priority: 'medium', sourceContext: 'antigravity-slot-folder' }),
        }).then((r) => {
          if (r.state === 'excluded' || r.state === 're-excluded') L.meshAttentionResolve()?.(`antigravity-backup-exclusion:${a.id}`, 'The sign-in folder is excluded from Time Machine again.');
        }).catch(() => undefined);
      }
      const {
        AntigravityQuotaReader, FileBrowserProfileMutex, NormalChromePagePort, resolveAntigravityProfile, setActiveAntigravityQuotaReader,
        ANTIGRAVITY_USAGE_URL: agyUsageUrl,
      } = await import('../providers/adapters/antigravity-cli/quotaReader.js');
      const { PlaywrightProfileRegistry: AgyProfileRegistry } = await import('../core/PlaywrightProfileRegistry.js');
      const agyProfiles = new AgyProfileRegistry({ stateDir: config.stateDir, projectDir: config.projectDir, listVaultNames: () => [] });
      // A signed-out usage page goes to the standard sign-in procedure (/subscription-signin,
      // run by a short helper session for that one browser profile). Never agy's own login.
      const { makeAgySignInHandOff } = await import('../providers/adapters/antigravity-cli/signInHandOff.js');
      const _antigravitySignInHandOff = makeAgySignInHandOff({
        spawn: async ({ name, prompt, maxDurationMinutes }) => (await sessionManager.spawnSession({
          name, prompt, maxDurationMinutes, disableProjectMcp: true, triggeredBy: 'antigravity-quota-signin',
        })).tmuxSession,
        runningSessionNames: () => sessionManager.listRunningSessions().map((x) => x.name),
        serverPort: config.port,
        usageUrl: agyUsageUrl,
        logger: { log: (m) => console.log(m), warn: (m) => console.warn(m) },
      });
      // D6: each account's recorded plan line (machine-local; a plan change self-heals after two reads).
      const agyPlansFile = path.join(config.stateDir, 'state', 'antigravity-plans.json');
      const agyPlans = (): Record<string, string> => {
        try { const v = JSON.parse(fs.readFileSync(agyPlansFile, 'utf8')); return v && typeof v === 'object' ? v as Record<string, string> : {}; } catch { return {}; /* @silent-fallback-ok — no plan recorded yet */ }
      };
      const agyReader = new AntigravityQuotaReader({
        listAccounts: () => subscriptionPool.list(),
        writeSnapshot: (accountId, snapshot) => { subscriptionPool.update(accountId, { lastQuota: snapshot }); },
        resolveProfile: (email) => resolveAntigravityProfile(agyProfiles, email),
        pages: new NormalChromePagePort({ agentHome: config.projectDir }),
        logger: { log: (m) => console.log(m), warn: (m) => console.warn(m) },
        raiseAttention: ({ key, title, body }) => {
          L.meshAttentionRaise()?.({ id: key, title, body, priority: 'medium', sourceContext: 'antigravity-quota-reader' });
        },
        resolveAttention: (key) => L.meshAttentionResolve()?.(key, 'The Antigravity usage page was read again.'),
        handOffSignIn: _antigravitySignInHandOff,
        selfMachineId: () => L.meshSelfId(),
        isSuspect: (accountId) => antigravityQuotaGate().hasSuspect(accountId),
        // D45/D63/P10: CLI /usage in the account's review home; the identity-stamped
        // snapshot is kept for the gate and published on the quota route.
        cliUsageCheck: agyWiringForGate.makeAgyCliUsageCheck({
          listAccounts: () => subscriptionPool.list(),
          launchPath: () => agyConfigForGate.resolveAgyBinaryPath(config.sessions?.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]),
          snapshots: agyCliSnapshots,
          log: (m) => console.log(m),
          warn: (m) => console.warn(m),
        }),
        // D35: the pool's liveness view (null until the mesh client is up ⇒ pull age decides).
        liveMachineIds: () => {
          const machines = L.listPoolMachines()?.();
          if (!machines) throw new Error('no mesh client yet'); // the reader falls back to pull age
          return machines.map((m) => m.machineId);
        },
        peerStates: (email) => agyPeerReadings.states(email),
        // D39: a deferred review canary retries when a reading shows room again.
        afterTick: (results) => {
          const room = results.some((r) => r.ok) && subscriptionPool.list()
            .some((a) => a.framework === AGY_POOL_FRAMEWORK && antigravityQuotaGate().peek(a, 'reviewer', Date.now(), { dryRun: true }).admit);
          if (room) void agyCanary.maybeRetryAgyCanary({ ...agyCanaryInput(), readerShowsRoom: true }).catch(() => undefined);
        },
        profileMutex: new FileBrowserProfileMutex(config.stateDir),
        planStore: {
          get: (accountId) => agyPlans()[accountId] ?? null,
          set: (accountId, plan) => {
            const next = { ...agyPlans(), [accountId]: plan };
            fs.mkdirSync(path.dirname(agyPlansFile), { recursive: true, mode: 0o700 });
            const tmp = `${agyPlansFile}.${process.pid}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
            fs.renameSync(tmp, agyPlansFile);
          },
        },
      });
      setActiveAntigravityQuotaReader(agyReader);
      agyReader.start();
      console.log(pc.green('  Antigravity quota reader started (checks every 10 minutes; one machine reads each account every 45)'));
    }
  } catch (err) {
    // @silent-fallback-ok (logged): without the reader, Antigravity readings age and admission books them unmeasured.
    console.warn(`[antigravity-quota] reader not started: ${err instanceof Error ? err.message : String(err)}`);
    if (!agySpawnGatesConfigured) await refuseAllAgySpawns(`Antigravity wiring failed before the spawn gates were configured: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Rollback move-aside (antigravity-ai-pro-lane §6.3): before any install of a release
  // older than the forward-compatible skip, set the Antigravity rows aside; this release
  // has the skip, so at boot put back any rows a previous downgrade set aside. F6: the
  // hook returns an undo; if the install/rollback then fails, the rows come back at once.
  try {
    const { makeAntigravityBeforeDowngrade, restoreAntigravityRowsAfterUpgrade } = await import('../providers/adapters/antigravity-cli/downgradeHold.js');
    const back = restoreAntigravityRowsAfterUpgrade(subscriptionPool, config.stateDir);
    if (back.restored > 0) console.log(pc.green(`  Antigravity accounts restored after an upgrade: ${back.restored}`));
    const agyBeforeDowngrade = makeAntigravityBeforeDowngrade(subscriptionPool, config.stateDir, (m) => console.log(m));
    updateChecker.addBeforeDowngrade((target) => agyBeforeDowngrade(target) ?? undefined);
    // D42/D55: topic pins are set aside too (their undo runs if the install fails), and an
    // agent whose only engine is Antigravity never rolls back below it (repoint / stay / roll forward).
    const { holdAgyPinsBeforeDowngrade, makeAgyDowngradeGuard } = await import('../providers/adapters/antigravity-cli/frameworkPinHold.js');
    updateChecker.addBeforeDowngrade((target) => holdAgyPinsBeforeDowngrade(config.stateDir, target).undo);
    const { DegradationReporter: DowngradeReporter } = await import('../monitoring/DegradationReporter.js');
    updateChecker.addDowngradeGuard(makeAgyDowngradeGuard({
      defaultFramework: () => config.sessions?.framework,
      enabledFrameworks: () => config.enabledFrameworks,
      // A13 (D68): the hold file lives in stateDir; without it a repoint is refused.
      stateDir: config.stateDir,
      // Main-release check: other live machines in this agent's pool.
      livePeerCount: () => (L.listPoolMachines()?.() ?? []).filter((m) => m.machineId !== L.meshSelfId()).length,
      // P16: the guard writes config.json (sessions.framework + framework) itself before calling
      // this, so this only updates the running server's in-memory config.
      repointDefault: (to) => {
        (config as { framework?: string }).framework = to;
        const sess = (config as { sessions?: { framework?: string } }).sessions;
        if (sess && typeof sess === 'object') sess.framework = to;
      },
      rollForward: (current) => {
        void autoUpdater.applyExactVersion(current, { reason: 'agy-roll-forward' }).then((r) => {
          if (r.ok) return;
          if (r.reason === 'custody-hold') {
            // Deliberate: a kept copy of the previous version holds installs (docs/specs/rollback-keeps-previous.md).
            _agyOwnerAlert?.('Your agent needs to move back to its earlier version to keep Antigravity working, but updates on this machine are held on purpose while a backup copy is being kept. It stays on the current version until that hold is lifted.', `agy-roll-forward-held:${current}`);
            return;
          }
          // A13/P12: the roll-forward failure notice goes to the alerts topic once (keyed by version).
          _agyOwnerAlert?.('Your agent hit a problem after an update and could not move back to the earlier version, because Antigravity is its only engine. It is staying on the current version and will keep trying to fix it.', `agy-roll-forward-failed:${current}`);
          DowngradeReporter.getInstance().report({
            feature: 'antigravity.roll-forward-failed',
            primary: 'the agent stays on a release that can run Antigravity',
            fallback: 'it keeps the current version and retries',
            reason: r.detail,
            impact: 'Your agent hit a problem after an update and could not move back to the earlier version, because Antigravity is its only engine. It is staying on the current version and will keep trying to fix it.',
          });
        }).catch(() => undefined);
      },
      record: (r) => DowngradeReporter.getInstance().report({
        feature: `antigravity.downgrade-${r.plan}`,
        primary: 'releases install as asked',
        fallback: r.message,
        reason: `v${r.currentVersion} → v${r.targetVersion}`,
        impact: r.message,
      }),
    }));
  } catch (err) {
    // @silent-fallback-ok (logged): restore retries at the next boot; an unset hook leaves downgrades as before.
    console.warn(`[antigravity] rollback move-aside not wired: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** D111 (+ P25): the one engine-offer card during a full Antigravity wall. */
export async function wireAgyEngineOffer(d: {
  config: InstarConfig;
  subscriptionPool: SubscriptionPool;
  sessionManager: SessionManager;
  enrollmentWizard: EnrollmentWizard;
  L: AgyServerLate;
}): Promise<void> {
  const { config, subscriptionPool, sessionManager, enrollmentWizard, L } = d;
  // D111 (+ P25): during a full Antigravity wall with no usable fallback engine, the
  // capacity-wait notice offers ONE Approve card that starts the deterministic sign-in for
  // one recommended engine (Codex when a ChatGPT login is held, else Claude), stating the
  // plan cost when a purchase is needed.
  if ((config.enabledFrameworks ?? []).includes(ANTIGRAVITY_CLI_FRAMEWORK as never)) {
    try {
      const { AgyEngineOffer, recommendEngine } = await import('../providers/adapters/antigravity-cli/engineOfferCard.js');
      const { CLAUDE_CODE_FRAMEWORK: offerClaude, CODEX_CLI_FRAMEWORK: offerCodex } = await import('../core/frameworkFacts.js');
      const accountsRoot = path.join(os.homedir(), '.instar', 'accounts', config.projectName);
      const engineOffer = new AgyEngineOffer({
        stateDir: config.stateDir,
        agentId: config.projectName,
        workBoard: () => (L.workBoardRuntime()?.svc ?? null) as never,
        recommend: () => {
          const rows = subscriptionPool.list();
          return recommendEngine({
            chatgptHeld: rows.some((a) => a.framework === offerCodex),
            claudeHeld: rows.some((a) => a.framework === offerClaude),
            driverAvailable: () => true, // EnrollmentWizard drives both the Codex and the Claude sign-in
          });
        },
        startLogin: async (framework) => {
          const door = framework === offerCodex ? 'codex' : 'claude';
          fs.mkdirSync(accountsRoot, { recursive: true, mode: 0o700 });
          let n = 1;
          while (fs.existsSync(path.join(accountsRoot, `${door}-${n}`)) || subscriptionPool.get(`${door}-${n}`)) n++;
          const id = `${door}-${n}`;
          const configHome = path.join(accountsRoot, id);
          fs.mkdirSync(configHome, { mode: 0o700 });
          await enrollmentWizard.start({ id, label: framework === offerCodex ? 'Codex' : 'Claude', provider: framework === offerCodex ? 'openai' : 'anthropic', framework, configHome });
        },
        ownerLine: (text, key) => _agyOwnerAlert?.(text, key),
        log: (m) => console.log(m),
      });
      sessionManager.setAgyEngineOffer((retryAtMs) => engineOffer.offerLine(retryAtMs));
      const offerTimer = setInterval(() => { void engineOffer.tick().catch(() => undefined); }, 60_000);
      offerTimer.unref?.();
    } catch (err) {
      console.warn(`[antigravity] engine offer not wired: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

/** D106: a delivered agent reply answers the conversation's Antigravity-held messages. */
export function wireAgyAnsweredHook(d: { sessionManager: SessionManager; telegram: TelegramAdapter | undefined; L: AgyServerLate }): void {
  const { sessionManager, telegram, L } = d;
  // D106 (requests-B §21): a delivered agent reply in a topic/channel answers the
  // conversation; only then are its Antigravity-held messages deleted (never on replay).
  // An automation row (the capacity-wait notice itself) is not an answer.
  {
    const agyAnswered = (target: { telegramTopicId?: number; slackChannelId?: string; slackThreadTs?: string }): void => {
      try { sessionManager.noteAgyConversationAnswered(target); } catch { /* @silent-fallback-ok — kept; a later lift re-replays */ }
    };
    if (telegram) {
      const tg = telegram;
      const priorAgy = tg.onMessageLogged;
      tg.onMessageLogged = (entry) => {
        if (priorAgy) priorAgy(entry);
        if (!entry.fromUser && entry.provenance === 'agent' && typeof entry.topicId === 'number') agyAnswered({ telegramTopicId: entry.topicId });
      };
    }
    const slackAdapter = L.slackAdapter();
    if (slackAdapter) {
      const sl = slackAdapter;
      const priorAgySlack = sl.onMessageLogged;
      sl.onMessageLogged = (entry) => {
        if (priorAgySlack) priorAgySlack(entry);
        if (!entry.fromUser && entry.provenance === 'agent' && entry.channelId) {
          agyAnswered({ slackChannelId: String(entry.channelId), ...(entry.threadTs ? { slackThreadTs: String(entry.threadTs) } : {}) });
        }
      };
    }
  }
}

/**
 * Round-9 D95 / A19 (D107): the tone gate's stand-in when no shared provider exists.
 * It always throws a provider error, so every review runs the deterministic floor;
 * it is reached through an IntelligenceRouter so each review mints a decisionRef.
 * Recorded as a degradation.
 */
export async function toneGateStandInProvider(config: InstarConfig): Promise<import('../core/IntelligenceRouter.js').IntelligenceRouter> {
  const provider = new (await import('../core/IntelligenceRouter.js')).IntelligenceRouter({
    defaultProvider: (await import('../core/toneGateNoRouteProvider.js')).toneGateNoRouteProvider(),
    defaultFramework: (config.sessions?.framework ?? CLAUDE_CODE_FRAMEWORK) as import('../core/intelligenceProviderFactory.js').IntelligenceFramework,
    resolveConfig: () => ({}),
    buildProvider: () => null,
  } as unknown as import('../core/IntelligenceRouter.js').IntelligenceRouterOptions);
  DegradationReporter.getInstance().report({
    feature: 'MessagingToneGate',
    primary: 'outbound messages reviewed by the LLM tone gate',
    fallback: "the tone gate's deterministic floor only (leaks, internal ids, self-stop shape)",
    reason: 'no-provider: no shared intelligence provider on this agent (no internal LLM route)',
    impact: 'Messages are still checked for leaks; tone judgments that need an LLM are skipped.',
  });
  return provider;
}
