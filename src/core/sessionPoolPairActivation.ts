import { withCodexSingleHostTopologyMutation, withCodexSingleHostTopologyMutationAsync, CodexSingleHostCustodyError, type CodexSingleHostTopologyToken } from './codexSingleHostCustody.js';
/**
 * Turning sharing on at an agent's first pairing
 * (docs/specs/session-pool-activation-at-pairing.md).
 *
 * The decision and the key list live here so both machines write the same thing. The
 * pairing response carries only a version, never values, so a response cannot hand a
 * joiner arbitrary config.
 */
import { publishRestartRequestFile } from './restartRequestFile.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { announceRestartRequestedToSettlement } from './restartRequestSignal.js';
import fs from 'node:fs';
import path from 'node:path';
import { migrateSecrets } from './SecretMigrator.js';
import type { EncryptedSecretPayload } from './SecretStore.js';
import {
  openTelegramHandover, sealTelegramHandover, type TelegramHandoverBinding, type TelegramHandoverRefusal,
  type TelegramHandoverPeople,
} from './telegramPairHandover.js';

export const PAIR_ACTIVATION_VERSION = 1;

/**
 * Update writes the shipped defaults into every agent's config, so `enabled:false` and
 * `stage:'dark'` are on disk whether or not anyone chose them. A choice is a value that
 * differs from those defaults, or the explicit `autoActivate:false` opt-out.
 */
const SHIPPED_POOL_DEFAULTS: Readonly<Record<string, unknown>> = {
  enabled: false, stage: 'dark', promotionModel: 'off', promotionCeiling: 'dark',
};

export type PairActivationDecision =
  | { activate: true; reason: 'first-pairing' | 're-pair' }
  | { activate: false; reason: 'not-first-pairing' | 'owner-choice' | 'money-layer-on' };

type Json = Record<string, unknown>;

function at(root: unknown, ...keys: string[]): unknown {
  return keys.reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Json)[k] : undefined), root);
}

/** True when this pool was started by a pairing; the newer behaviours run only then. */
export function activatedAtPairing(config: unknown): boolean {
  return typeof at(config, 'multiMachine', 'sessionPool', 'activatedAtPairing') === 'string';
}

/**
 * Decide before the joiner is stored, so `otherMachineIds` is every registry entry other
 * than this machine, revoked ones included, and does not yet hold a new joiner.
 */
export function decidePairActivation(input: {
  fileConfig: unknown;
  otherMachineIds: readonly string[];
  joinerMachineId: string;
}): PairActivationDecision {
  const { fileConfig, otherMachineIds, joinerMachineId } = input;
  // The same machine pairing again is how a failed token handover recovers. A valid
  // pairing code is still required, and any other machine counts as a third.
  if (activatedAtPairing(fileConfig)) {
    return otherMachineIds.length === 1 && otherMachineIds[0] === joinerMachineId
      ? { activate: true, reason: 're-pair' }
      : { activate: false, reason: 'not-first-pairing' };
  }
  if (otherMachineIds.length > 0) return { activate: false, reason: 'not-first-pairing' };
  const pool = at(fileConfig, 'multiMachine', 'sessionPool');
  const chose = at(pool, 'autoActivate') === false
    || Object.entries(SHIPPED_POOL_DEFAULTS).some(([k, shipped]) => at(pool, k) !== undefined && at(pool, k) !== shipped);
  if (chose) return { activate: false, reason: 'owner-choice' };
  if (at(fileConfig, 'routingSpend', 'money', 'enabled') === true) return { activate: false, reason: 'money-layer-on' };
  return { activate: true, reason: 'first-pairing' };
}

/** The only list of keys. `activatedAtPairing` is added by `applyPairActivationKeys`. */
export const POOL_ACTIVATION_KEYS: ReadonlyArray<readonly [path: string, value: unknown]> = [
  ['multiMachine.sessionPool.enabled', true],
  ['multiMachine.sessionPool.dryRun', false],
  ['multiMachine.sessionPool.promotionModel', 'auto-climb'],
  ['multiMachine.sessionPool.promotionCeiling', 'shadow'],
  ['multiMachine.sessionPool.inboundQueue.enabled', true],
  ['multiMachine.sessionPool.inboundQueue.dryRun', false],
  ['multiMachine.sessionPool.duplicateReconciler.enabled', true],
  ['multiMachine.coherenceJournal.replication.enabled', true],
  ['multiMachine.pollFollowsLease.enabled', true],
  ['multiMachine.pollFollowsLease.dryRun', false],
  // session-pool-takeover-at-pairing: the spare keeps a lease it took, with no git remote to confirm over.
  ['multiMachine.leaseSelfHeal.soloCaptainHold.enabled', true],
  ['multiMachine.leaseSelfHeal.soloCaptainHold.requireLastingLink', true],
  // `multiMachine.leaseSelfHeal.soloCaptainHold.pairRole` differs per side: see applyPairActivationKeys.
];

function setPath(root: Json, dotted: string, value: unknown): void {
  const parts = dotted.split('.');
  let node = root;
  for (const part of parts.slice(0, -1)) {
    if (typeof node[part] !== 'object' || node[part] === null) node[part] = {};
    node = node[part] as Json;
  }
  node[parts[parts.length - 1]] = value;
}

/**
 * Same result on both machines. Values are overwritten because the defaults are already
 * on disk and the decision has ruled out a choice. `stage` is removed so a joiner starts
 * dark under the `shadow` ceiling whatever its home held.
 */
export function applyPairActivationKeys(fileConfig: Json, nowIso: string, role: PairRole, pairedWith: string): Json {
  const next = structuredClone(fileConfig);
  for (const [dotted, value] of POOL_ACTIVATION_KEYS) setPath(next, dotted, value);
  // Decides who is in charge until a lasting link is proved, so exactly one machine ever is.
  setPath(next, 'multiMachine.leaseSelfHeal.soloCaptainHold.pairRole', role);
  setPath(next, 'multiMachine.leaseSelfHeal.soloCaptainHold.pairedWith', pairedWith);
  setPath(next, 'multiMachine.sessionPool.activatedAtPairing', nowIso);
  delete ((next.multiMachine as Json).sessionPool as Json).stage;
  return next;
}

/** Temp file and rename, so a crash mid-write cannot leave a half-written config. */
export function writeConfigAtomic(configPath: string, config: Json, topologyToken?: CodexSingleHostTopologyToken): void {
  return withCodexSingleHostTopologyMutation(fs.realpathSync(path.dirname(configPath)), 'config', config, () => {
    const temp = `${configPath}.pair-activation.tmp`;
    const fd = fs.openSync(temp, 'w', 0o600);
    try { fs.writeFileSync(fd, `${JSON.stringify(config, null, 2)}\n`); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(temp, configPath);
    const parent = fs.openSync(path.dirname(configPath), fs.constants.O_RDONLY | fs.constants.O_DIRECTORY);
    try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }

  }, topologyToken);
}

const decisionPath = (stateDir: string) => path.join(stateDir, 'state', 'pool-pair-activation.json');

/** Read by the readiness report, so a declined activation says why. */
export function readPairDecision(stateDir: string): (PairActivationDecision & { at: string }) | null {
  try {
    return JSON.parse(fs.readFileSync(decisionPath(stateDir), 'utf-8'));
  } catch {
    return null; // @silent-fallback-ok — no pairing has been decided on this machine
  }
}

function recordPairDecision(stateDir: string, decision: PairActivationDecision, nowIso: string): void {
  fs.mkdirSync(path.dirname(decisionPath(stateDir)), { recursive: true });
  fs.writeFileSync(decisionPath(stateDir), JSON.stringify({ ...decision, at: nowIso }, null, 2));
}

export type PairRole = 'inviter' | 'joiner';

export type InviterPairResponse = {
  /** `role` is the joiner's: normally `joiner`, but a rebuilt first machine pairing back through its partner is not. */
  sessionPoolActivation?: { version: number; role?: PairRole };
  telegramHandover?: EncryptedSecretPayload;
};

/** Called before the joiner is stored. A fault here must never fail the pairing itself. */
export function decideInviterPairActivation(input: {
  stateDir: string;
  otherMachineIds: readonly string[];
  joinerMachineId: string;
}): PairActivationDecision | null {
  try {
    const fileConfig = JSON.parse(fs.readFileSync(path.join(input.stateDir, 'config.json'), 'utf-8'));
    return decidePairActivation({ ...input, fileConfig });
  } catch (err) {
    console.warn('[pair] sharing was not turned on; could not read this machine\'s config:', err);
    DegradationReporter.getInstance().report({
      feature: 'sessionPool.pairActivation',
      primary: 'Decide at the first pairing whether to turn sharing on',
      fallback: 'The pairing completes and sharing stays off',
      reason: `Could not read this machine's config: ${err instanceof Error ? err.message : String(err)}`,
      impact: 'The new machine is paired but conversations stay on the first machine until sharing is turned on',
    });
    return null;
  }
}

function reportPairActivationFailure(err: unknown): { response: InviterPairResponse; restart: boolean } {
  console.warn('[pair] sharing was not turned on:', err);
  DegradationReporter.getInstance().report({
    feature: 'sessionPool.pairActivation',
    primary: 'Turn sharing on at the first pairing',
    fallback: 'The pairing completes and sharing stays off',
    reason: `Activation failed: ${err instanceof Error ? err.message : String(err)}`,
    impact: 'The new machine is paired but conversations stay on the first machine until sharing is turned on',
  });
  return { response: {}, restart: false };
}

/**
 * Called after the joiner is stored. On a first pairing it writes the keys; a re-pair only
 * sends the handover again. Returns what to add to the response and whether to restart.
 */
export function finishInviterPairActivation(input: {
  stateDir: string;
  decision: PairActivationDecision;
  telegram: ({ botToken: string; chatId: string } & TelegramHandoverPeople) | null;
  pairingSessionId: string;
  joinerMachineId: string;
  joinerEncryptionPublicKey: string;
  now: Date;
}): { response: InviterPairResponse; restart: boolean } {
  // An owned regular file cannot contain a seal or admit any activation effect.
  // Preserve the ordinary sharing-off report for this known path conflict only;
  // absent, unreadable, symlinked or malformed authority is not guessed unsealed.
  const root = fs.lstatSync(input.stateDir);
  if (root.isFile() && !root.isSymbolicLink() && typeof process.getuid === 'function'
    && root.uid === process.getuid() && root.nlink === 1) {
    return reportPairActivationFailure(new Error('The state directory path is an existing regular file'));
  }
  if (!root.isDirectory() || root.isSymbolicLink()) throw new CodexSingleHostCustodyError();
  const stateDir = fs.realpathSync(input.stateDir), pinnedRoot = fs.lstatSync(stateDir);
  if (!pinnedRoot.isDirectory() || pinnedRoot.isSymbolicLink()
    || pinnedRoot.dev !== root.dev || pinnedRoot.ino !== root.ino) throw new CodexSingleHostCustodyError();
  return withCodexSingleHostTopologyMutation<ReturnType<typeof finishInviterPairActivation>>(stateDir, 'pool', undefined, topologyToken => {
    const { decision, telegram, now } = input;
    const nowIso = now.toISOString();
    try {
      recordPairDecision(stateDir, decision, nowIso);
      if (!decision.activate) {
        console.log(`[pair] sharing stays off: ${decision.reason}`);
        return { response: {}, restart: false };
      }
      const first = decision.reason === 'first-pairing';
      if (first) {
        const configPath = path.join(stateDir, 'config.json');
        writeConfigAtomic(configPath, applyPairActivationKeys(JSON.parse(fs.readFileSync(configPath, 'utf-8')), nowIso, 'inviter', input.joinerMachineId), topologyToken);
      }
      const telegramHandover = telegram ? sealTelegramHandover({
        ...telegram,
        pairingSessionId: input.pairingSessionId,
        joinerMachineId: input.joinerMachineId,
        joinerEncryptionPublicKey: input.joinerEncryptionPublicKey,
        now,
      }) : undefined;
      return {
        response: {
          sessionPoolActivation: { version: PAIR_ACTIVATION_VERSION, role: roleForJoiner(stateDir) },
          ...(telegramHandover ? { telegramHandover } : {}),
        },
        restart: first,
      };
    } catch (err) {
      if (err instanceof CodexSingleHostCustodyError) throw err;
      return reportPairActivationFailure(err);
    }

  });
}

/** The other side of this machine's own role, so a pair never holds two joiners. */
function roleForJoiner(stateDir: string): PairRole {
  const own = at(JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8')), 'multiMachine', 'leaseSelfHeal', 'soloCaptainHold', 'pairRole');
  return own === 'joiner' ? 'inviter' : 'joiner';
}

/** The inviter reads activation at boot, so it restarts once the joiner has its answer. */
export async function requestPairActivationRestart(stateDir: string, now: Date): Promise<void> {
  return withCodexSingleHostTopologyMutationAsync(fs.realpathSync(stateDir), 'pool', undefined, async () => {
    // planned-restart-keeps-lead §1 step 1: the holder's window renewal is signed and persisted before
    // this returns. Keep the topology exclusion until the subscriber actually settles,
    // even when the legacy announcement deadline would already have elapsed.
    await announceRestartRequestedToSettlement({ requestedBy: 'session-pool-activation', reason: 'sharing turned on at the first pairing', requestedAt: now.toISOString() });
    const flagPath = path.join(stateDir, 'state', 'restart-requested.json');
    fs.mkdirSync(path.dirname(flagPath), { recursive: true });
    publishRestartRequestFile(flagPath, JSON.stringify({
      requestedAt: now.toISOString(),
      requestedBy: 'session-pool-activation',
      reason: 'sharing turned on at the first pairing',
      plannedRestart: true,
      expiresAt: new Date(now.getTime() + 60 * 60_000).toISOString(),
      pid: process.pid,
    }, null, 2));

  });
}

function fillMissingPeople(entry: Json, people: TelegramHandoverPeople): boolean {
  let filled = false;
  const own = entry.authorizedUserIds;
  if (people.authorizedUserIds?.length && !(Array.isArray(own) && own.length > 0)) {
    entry.authorizedUserIds = people.authorizedUserIds;
    filled = true;
  }
  if (people.ownerUserId != null && entry.ownerUserId == null && at(entry, 'promptGate', 'ownerId') == null) {
    entry.ownerUserId = people.ownerUserId;
    filled = true;
  }
  return filled;
}

/**
 * The joiner's half, run before its server first starts. The pool keys are written whether
 * or not the token opens: a machine without it cannot serve, hands messages back, and
 * readiness keeps the pair dark until the owner pairs it again.
 */
export function applyJoinerPairActivation(input: {
  configPath: string;
  stateDir: string;
  response: InviterPairResponse;
  binding: TelegramHandoverBinding;
  encryptionPrivateKeyPem: string | null;
  now: Date;
  /** Who this machine paired with. Absent only from a response with no identity, which waits on every peer. */
  inviterMachineId?: string;
}): {
  activated: boolean;
  telegram: 'written' | 'not-offered' | 'kept-existing' | TelegramHandoverRefusal | 'no-key';
  /** An existing Telegram entry gained a list or owner. A running server needs a restart to use it. */
  peopleFilled?: boolean;
  /** An existing Telegram entry could not be checked against the handover. */
  peopleUnchecked?: boolean;
} {
  return withCodexSingleHostTopologyMutation<ReturnType<typeof applyJoinerPairActivation>>(fs.realpathSync(input.stateDir), 'pool', undefined, topologyToken => {
    const { configPath, stateDir, response, now } = input;
    if (response.sessionPoolActivation?.version !== PAIR_ACTIVATION_VERSION) return { activated: false, telegram: 'not-offered' };
    // Pairing again only resends the token: anything the owner changed here since stands.
    const onDisk = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Json;
    const config = activatedAtPairing(onDisk) ? onDisk : applyPairActivationKeys(
      onDisk,
      now.toISOString(),
      response.sessionPoolActivation?.role === 'inviter' ? 'inviter' : 'joiner',
      input.inviterMachineId ?? '',
    );
    let telegram: 'written' | 'not-offered' | 'kept-existing' | TelegramHandoverRefusal | 'no-key' = 'not-offered';
    let peopleFilled = false;
    let peopleUnchecked = false;
    if (response.telegramHandover) {
      const messaging = Array.isArray(config.messaging) ? config.messaging as Json[] : [];
      const existing = messaging.find((m) => m?.type === 'telegram');
      if (!input.encryptionPrivateKeyPem) {
        telegram = existing ? 'kept-existing' : 'no-key';
        peopleUnchecked = !!existing;
      } else {
        const opened = openTelegramHandover({
          sealed: response.telegramHandover,
          expected: input.binding,
          encryptionPrivateKeyPem: input.encryptionPrivateKeyPem,
          now,
        });
        if (existing) {
          telegram = 'kept-existing';
          // Pairing again is how a machine joined without these gets them. Its own list stands.
          const own = at(existing, 'config') as Json | undefined;
          if (opened.ok && own) peopleFilled = fillMissingPeople(own, opened);
          else peopleUnchecked = true;
        } else if (opened.ok) {
          const entry: Json = { token: opened.botToken, chatId: opened.chatId, pollIntervalMs: 2000, stallTimeoutMinutes: 5 };
          fillMissingPeople(entry, opened);
          config.messaging = [...messaging, { type: 'telegram', enabled: true, config: entry }];
          telegram = 'written';
        } else telegram = opened.refusal;
      }
    }
    writeConfigAtomic(configPath, config, topologyToken);
    // Moves the literal token into the encrypted store straight away.
    if (telegram === 'written') migrateSecrets(configPath, stateDir);
    return { activated: true, telegram, peopleFilled, peopleUnchecked };

  });
}
