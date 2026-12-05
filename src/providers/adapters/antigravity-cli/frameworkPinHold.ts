/**
 * Rollback safety for Antigravity framework pins (Echo round-6 D5, as revised
 * by round-7 D42 and D55).
 *
 * A release older than the one that knows `antigravity-cli` drops a topic pin
 * to it. So before an install of such a release (the UpdateChecker
 * before-downgrade hook) this module records a LOCAL OVERLAY — never an edit:
 *   - D55: holds never edit tracked or replicated stores. jobs.json and
 *     .instar/jobs/ are git-synced, and TopicProfileStore replicates, so the
 *     hold only SNAPSHOTS, into `state/antigravity-pins-held.json` (git-ignored,
 *     machine-local, no replication delta): every agy topic pin in the local
 *     mirror `state/topic-frameworks.json` and every agy `current`/`previous`
 *     slot in `state/topic-profiles.json`.
 *   - Jobs are not held at all. On the current main release AgentMdJobLoader
 *     rejects an unknown framework PER MANIFEST (a `manifest-invalid` problem
 *     for that one job, logged), and jobs.json does not validate the field, so
 *     an older release skips those jobs and the rest load. Nothing is edited.
 *   - D42: each hold carries a GENERATION and the value at hold time. At the
 *     next boot of a release that knows antigravity-cli, restore puts a pin
 *     back only where the older release dropped it (slot now empty); a slot
 *     still holding the held value needs nothing; a slot holding a DIFFERENT
 *     value was written after the hold and wins (reported as a conflict for
 *     the agent's repair queue).
 *
 * It also decides what happens to a downgrade when Antigravity is the
 * default or only engine (D42, replacing D5's refusal): point the default at
 * another enabled engine and proceed; with none, roll FORWARD (reinstall the
 * current version) instead of back, with one owner notice only if that fails
 * too; a version-skew self-heal with no crash and no other engine stays put.
 *
 * Restore must run BEFORE the topic stores read their files at boot.
 *
 * Round 8:
 *   - D68: moving the default `framework` off antigravity before a downgrade is
 *     itself a HELD FIELD (state/antigravity-default-held.json, machine-local):
 *     a generation and the value written. At the next boot of a release that
 *     knows antigravity-cli it is restored under the same rule as the pins:
 *     still the written value → put Antigravity back; already Antigravity →
 *     nothing to do; any other value was chosen after the hold and wins
 *     (a conflict for the repair queue).
 *   - Main-release check (helper D, 2026-12-01): on v1.3.2212,
 *     TopicProfileStore keeps a stored pin verbatim at load (sanitizeProfile
 *     does not validate `framework`), and the legacy mirror is regenerated
 *     verbatim, so a downgraded machine does not rewrite its OWN pins. But a
 *     pin that ARRIVES on that machine through the pull-at-acquire carrier
 *     (TopicProfileTransferCarrier → replaceEntry with revalidate) has an
 *     unknown framework clamped away and persisted, and a later acquire by
 *     another machine pulls that clamped entry onward. A peer that pulls it
 *     holds no overlay, so the pin is lost there. Therefore, with live peers
 *     and any Antigravity pin, the downgrade is refused and rolled forward
 *     (`dropsPinsOnPeers`), like an Antigravity-only agent.
 */
import fs from 'node:fs';
import path from 'node:path';
import { versionAtLeast } from '../../../core/poolSignedReads.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../../../core/frameworkFacts.js';
import type { DowngradeReason } from '../../../core/UpdateChecker.js';

/** The first release that knows `antigravity-cli` (the release after v1.3.2212). */
export const AGY_FRAMEWORK_MIN_VERSION = '1.3.2213';
export const AGY_PINS_HELD_RELATIVE = 'state/antigravity-pins-held.json';

interface HeldSlot { framework: string; model: string | null }
interface HeldFile {
  version: 2;
  generation: number;
  heldAt: string;
  targetVersion: string;
  restoredAt: string | null;
  profiles: Record<string, { current?: HeldSlot; previous?: HeldSlot }>;
  legacyTopics: Record<string, string>;
}

export function agyPinsHeldPath(stateDir: string): string {
  return path.join(stateDir, ...AGY_PINS_HELD_RELATIVE.split('/'));
}
const profilesPath = (stateDir: string) => path.join(stateDir, 'state', 'topic-profiles.json');
const legacyPath = (stateDir: string) => path.join(stateDir, 'state', 'topic-frameworks.json');

function readJson(file: string): unknown {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return undefined; } // @silent-fallback-ok — absent/unreadable file holds no pins
}
function writeJsonAtomic(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.agyhold.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export interface HoldResult { needed: boolean; generation: number; topics: number; undo: () => void }

/**
 * Before installing `targetVersion`: when it predates antigravity-cli, snapshot
 * every agy topic pin into the overlay. Edits no store. Throws when the overlay
 * cannot be written (the install must then be refused).
 */
export function holdAgyPinsBeforeDowngrade(stateDir: string, targetVersion: string, minimumVersion: string = AGY_FRAMEWORK_MIN_VERSION): HoldResult {
  if (versionAtLeast(targetVersion, minimumVersion)) return { needed: false, generation: 0, topics: 0, undo: () => {} };
  const prior = readJson(agyPinsHeldPath(stateDir));
  const priorGen = isObj(prior) && typeof prior.generation === 'number' ? prior.generation : 0;
  const held: HeldFile = { version: 2, generation: priorGen + 1, heldAt: new Date().toISOString(), targetVersion, restoredAt: null, profiles: {}, legacyTopics: {} };
  // An earlier hold not yet restored keeps its pins (a second downgrade must not forget them).
  if (isObj(prior) && prior.restoredAt == null) {
    const pr = prior as unknown as HeldFile;
    held.profiles = { ...(pr.profiles ?? {}) };
    held.legacyTopics = { ...(pr.legacyTopics ?? {}) };
  }

  const prof = readJson(profilesPath(stateDir));
  if (isObj(prof) && isObj(prof.topics)) {
    for (const [key, entry] of Object.entries(prof.topics)) {
      if (!isObj(entry)) continue;
      for (const slot of ['current', 'previous'] as const) {
        const v = entry[slot];
        if (isObj(v) && v.framework === ANTIGRAVITY_CLI_FRAMEWORK) {
          (held.profiles[key] ??= {})[slot] = { framework: ANTIGRAVITY_CLI_FRAMEWORK, model: typeof v.model === 'string' ? v.model : null };
        }
      }
    }
  }
  const legacy = readJson(legacyPath(stateDir));
  if (isObj(legacy) && isObj(legacy.topics)) {
    for (const [key, fw] of Object.entries(legacy.topics)) {
      if (fw === ANTIGRAVITY_CLI_FRAMEWORK) held.legacyTopics[key] = fw;
    }
  }
  const topics = new Set([...Object.keys(held.profiles), ...Object.keys(held.legacyTopics)]).size;
  if (topics === 0) return { needed: true, generation: held.generation, topics: 0, undo: () => {} };
  writeJsonAtomic(agyPinsHeldPath(stateDir), held);
  // Nothing was edited, so a failed install only marks the overlay done.
  const undo = (): void => { restoreAgyPinsAfterUpgrade(stateDir); };
  return { needed: true, generation: held.generation, topics, undo };
}

export interface RestoreResult { topics: number; unchanged: number; conflicts: string[]; generation: number }

/**
 * At boot of a release that knows antigravity-cli (and as the undo of a failed
 * install): put back each held pin whose slot is now EMPTY; leave a slot still
 * at the held value; report a slot written since (it wins). Idempotent; the
 * overlay is marked restored, never deleted.
 */
export function restoreAgyPinsAfterUpgrade(stateDir: string): RestoreResult {
  const raw = readJson(agyPinsHeldPath(stateDir));
  if (!isObj(raw) || raw.version !== 2 || raw.restoredAt != null) return { topics: 0, unchanged: 0, conflicts: [], generation: 0 };
  const held = raw as unknown as HeldFile;
  let topics = 0; let unchanged = 0; const conflicts: string[] = [];

  const prof = readJson(profilesPath(stateDir));
  if (isObj(prof) && isObj(prof.topics) && Object.keys(held.profiles).length > 0) {
    let changed = false;
    for (const [key, slots] of Object.entries(held.profiles)) {
      const entry = prof.topics[key];
      if (!isObj(entry)) { conflicts.push(`profile:${key}:entry-gone`); continue; }
      for (const slot of ['current', 'previous'] as const) {
        const h = slots[slot];
        if (!h) continue;
        const v = entry[slot];
        if (!isObj(v)) { if (slot === 'current') conflicts.push(`profile:${key}:${slot}-gone`); continue; }
        if (v.framework === h.framework) { if (slot === 'current') unchanged += 1; continue; }
        if (v.framework === null || v.framework === undefined) {
          v.framework = h.framework;
          v.model = h.model;
          changed = true;
          if (slot === 'current') topics += 1;
        } else if (slot === 'current') {
          conflicts.push(`profile:${key}:${slot}-repinned`);
        }
      }
    }
    if (changed) writeJsonAtomic(profilesPath(stateDir), prof);
  }

  if (Object.keys(held.legacyTopics).length > 0) {
    const legacy = readJson(legacyPath(stateDir));
    const base = isObj(legacy) && isObj(legacy.topics) ? legacy : { updatedAt: new Date().toISOString(), topics: {} as Record<string, unknown> };
    const t = base.topics as Record<string, unknown>;
    let changed = false;
    for (const [key, fw] of Object.entries(held.legacyTopics)) {
      if (t[key] === undefined) { t[key] = fw; changed = true; }
      else if (t[key] !== fw) conflicts.push(`mirror:${key}:repinned`);
    }
    if (changed) { base.updatedAt = new Date().toISOString(); writeJsonAtomic(legacyPath(stateDir), base); }
  }

  writeJsonAtomic(agyPinsHeldPath(stateDir), { ...held, restoredAt: new Date().toISOString(), conflicts });
  return { topics, unchanged, conflicts, generation: held.generation };
}

/** True when antigravity-cli is the ONLY enabled framework. */
export function antigravityIsOnlyEnabledFramework(enabled: readonly string[] | null | undefined): boolean {
  const list = (enabled ?? []).filter((f) => typeof f === 'string' && f.length > 0);
  return list.includes(ANTIGRAVITY_CLI_FRAMEWORK) && list.every((f) => f === ANTIGRAVITY_CLI_FRAMEWORK);
}

// ── D68: the default engine as a held field ─────────────────────────────────

export const AGY_DEFAULT_HELD_RELATIVE = 'state/antigravity-default-held.json';
interface DefaultHeldFile { version: 1; generation: number; heldAt: string; targetVersion: string; from: string; written: string; restoredAt: string | null; outcome?: string; before?: { sessionsFramework: string | null; framework: string | null } }
export function agyDefaultHeldPath(stateDir: string): string {
  return path.join(stateDir, ...AGY_DEFAULT_HELD_RELATIVE.split('/'));
}

/**
 * P16 (round 9): the older release resolves its engine from `sessions.framework`
 * FIRST, and an unknown first entry of `enabledFrameworks` falls to Claude Code
 * (main:src/core/Config.ts ~566) — so list order cannot carry the move. The
 * repoint writes `sessions.framework` EXPLICITLY (and the top-level `framework`
 * when present), atomically, and returns the values it replaced.
 */
export function writeAgyDefaultToConfig(stateDir: string, to: string): { sessionsFramework: string | null; framework: string | null } {
  const file = path.join(stateDir, 'config.json');
  const raw = readJson(file);
  if (!isObj(raw)) throw new Error('config.json could not be read, so the default engine was not moved');
  const sessions = isObj(raw.sessions) ? raw.sessions : {};
  const before = {
    sessionsFramework: typeof sessions.framework === 'string' ? sessions.framework : null,
    framework: typeof raw.framework === 'string' ? raw.framework : null,
  };
  sessions.framework = to;
  raw.sessions = sessions;
  if ('framework' in raw) raw.framework = to;
  writeJsonAtomic(file, raw);
  return before;
}

/** Read the default engine the way the older release does: sessions.framework first. */
export function readAgyDefaultFromConfig(stateDir: string): string | null {
  const raw = readJson(path.join(stateDir, 'config.json'));
  if (!isObj(raw)) return null;
  if (isObj(raw.sessions) && typeof raw.sessions.framework === 'string') return raw.sessions.framework;
  return typeof raw.framework === 'string' ? raw.framework : null;
}

/** Put back what writeAgyDefaultToConfig replaced (null = the key was absent). */
function restoreAgyDefaultInConfig(stateDir: string, before: { sessionsFramework: string | null; framework: string | null }, from: string): void {
  const file = path.join(stateDir, 'config.json');
  const raw = readJson(file);
  if (!isObj(raw)) throw new Error('config.json could not be read');
  const sessions = isObj(raw.sessions) ? raw.sessions : {};
  if (before.sessionsFramework === null) delete sessions.framework; else sessions.framework = before.sessionsFramework;
  raw.sessions = sessions;
  if ('framework' in raw) raw.framework = before.framework ?? from;
  writeJsonAtomic(file, raw);
}

/** Record the move BEFORE writing config. Throws when the record cannot be written (the move must not happen). */
export function holdAgyDefaultBeforeRepoint(stateDir: string, input: { targetVersion: string; written: string; before?: { sessionsFramework: string | null; framework: string | null } }): { generation: number } {
  const prior = readJson(agyDefaultHeldPath(stateDir));
  const priorGen = isObj(prior) && typeof prior.generation === 'number' ? prior.generation : 0;
  // A move not yet restored keeps its original `from` (a second downgrade must not forget Antigravity).
  const held: DefaultHeldFile = { version: 1, generation: priorGen + 1, heldAt: new Date().toISOString(), targetVersion: input.targetVersion, from: ANTIGRAVITY_CLI_FRAMEWORK, written: input.written, restoredAt: null, ...(input.before ? { before: input.before } : {}) };
  writeJsonAtomic(agyDefaultHeldPath(stateDir), held);
  return { generation: held.generation };
}

export type DefaultRestoreResult = { outcome: 'none' | 'restored' | 'unchanged' | 'conflict'; generation: number; current?: string | null };

/**
 * At boot of a release that knows antigravity-cli: same rule as the pins. Idempotent.
 * Without `cfg`, it reads and writes config.json's `sessions.framework` (P16),
 * putting back exactly the values the repoint replaced.
 */
export function restoreAgyDefaultAfterUpgrade(stateDir: string, cfg?: { read: () => string | null | undefined; write: (framework: string) => void }): DefaultRestoreResult {
  const raw = readJson(agyDefaultHeldPath(stateDir));
  if (!isObj(raw) || raw.version !== 1 || raw.restoredAt != null) return { outcome: 'none', generation: 0 };
  const held = raw as unknown as DefaultHeldFile;
  const read = cfg ? cfg.read : () => readAgyDefaultFromConfig(stateDir);
  const write = cfg ? cfg.write : () => restoreAgyDefaultInConfig(stateDir, held.before ?? { sessionsFramework: held.from, framework: null }, held.from);
  const current = read() ?? null;
  let outcome: DefaultRestoreResult['outcome'];
  if (current === held.from) outcome = 'unchanged';
  else if (current === held.written) { write(held.from); outcome = 'restored'; }
  else outcome = 'conflict';
  writeJsonAtomic(agyDefaultHeldPath(stateDir), { ...held, restoredAt: new Date().toISOString(), outcome });
  return { outcome, generation: held.generation, current };
}

/** True when this machine holds any Antigravity topic pin (profiles or legacy mirror). */
export function hasAgyTopicPins(stateDir: string): boolean {
  const prof = readJson(profilesPath(stateDir));
  if (isObj(prof) && isObj(prof.topics)) {
    for (const e of Object.values(prof.topics)) {
      if (isObj(e) && (['current', 'previous'] as const).some((k) => isObj(e[k]) && (e[k] as Record<string, unknown>).framework === ANTIGRAVITY_CLI_FRAMEWORK)) return true;
    }
  }
  const legacy = readJson(legacyPath(stateDir));
  return isObj(legacy) && isObj(legacy.topics) && Object.values(legacy.topics).includes(ANTIGRAVITY_CLI_FRAMEWORK);
}

export type AgyDowngradePlan =
  | { kind: 'proceed' }
  | { kind: 'repoint-default'; to: string }
  | { kind: 'roll-forward' }
  | { kind: 'stay' };

/** D42: what to do with a downgrade to a release that cannot run antigravity-cli. */
export function planAgyDowngrade(input: {
  targetVersion: string;
  defaultFramework: string | null | undefined;
  enabledFrameworks: readonly string[] | null | undefined;
  reason: DowngradeReason;
  minimumVersion?: string;
  /** Main-release check: live peers + any agy pin = the older release's transfer clamp would carry dropped pins to peers. */
  dropsPinsOnPeers?: boolean;
}): AgyDowngradePlan {
  if (versionAtLeast(input.targetVersion, input.minimumVersion ?? AGY_FRAMEWORK_MIN_VERSION)) return { kind: 'proceed' };
  if (input.dropsPinsOnPeers === true) return input.reason === 'skew' ? { kind: 'stay' } : { kind: 'roll-forward' };
  const enabled = (input.enabledFrameworks ?? []).filter((f) => typeof f === 'string' && f.length > 0);
  const agyIsDefault = input.defaultFramework === ANTIGRAVITY_CLI_FRAMEWORK;
  if (!agyIsDefault && !antigravityIsOnlyEnabledFramework(enabled)) return { kind: 'proceed' };
  const other = enabled.find((f) => f !== ANTIGRAVITY_CLI_FRAMEWORK);
  if (other) return agyIsDefault ? { kind: 'repoint-default', to: other } : { kind: 'proceed' };
  return input.reason === 'skew' ? { kind: 'stay' } : { kind: 'roll-forward' };
}

/**
 * The UpdateChecker downgrade guard (setDowngradeGuard). It acts on the plan:
 * repoints the default (then lets the downgrade proceed), or refuses and asks
 * the caller to roll forward, or refuses and stays. Every non-proceed outcome is
 * recorded for the agent's repair queue.
 */
export function makeAgyDowngradeGuard(d: {
  defaultFramework: () => string | null | undefined;
  enabledFrameworks: () => readonly string[] | null | undefined;
  /**
   * After the guard has written `sessions.framework` in config.json itself (P16),
   * update the running server's in-memory config. Throwing refuses the downgrade.
   */
  repointDefault: (to: string) => void;
  /** Reinstall the CURRENT version (fire and forget); the caller sends one owner notice if that fails. */
  rollForward: (currentVersion: string) => void;
  record: (r: { plan: AgyDowngradePlan['kind']; targetVersion: string; currentVersion: string; message: string }) => void;
  minimumVersion?: string;
  /** D68: where the default-engine hold is written (required to repoint). */
  stateDir?: string;
  /** Number of other live machines in this agent's pool (main-release check). */
  livePeerCount?: () => number;
}): (targetVersion: string, currentVersion: string, reason: DowngradeReason) => string | null {
  return (targetVersion, currentVersion, reason) => {
    let dropsPinsOnPeers = false;
    try { dropsPinsOnPeers = (d.livePeerCount?.() ?? 0) > 0 && !!d.stateDir && hasAgyTopicPins(d.stateDir); } catch { dropsPinsOnPeers = true; } // @silent-fallback-ok — unknown peers: assume the drop would spread (roll forward)
    const plan = planAgyDowngrade({
      targetVersion, reason, defaultFramework: d.defaultFramework(), enabledFrameworks: d.enabledFrameworks(), dropsPinsOnPeers,
      ...(d.minimumVersion ? { minimumVersion: d.minimumVersion } : {}),
    });
    const note = (message: string): void => {
      try { d.record({ plan: plan.kind, targetVersion, currentVersion, message }); } catch { /* @silent-fallback-ok: the decision stands even if the record fails */ }
    };
    if (plan.kind === 'proceed') return null;
    if (plan.kind === 'repoint-default') {
      // D68: the hold is written first; no hold, no move (throws → the downgrade is refused).
      if (!d.stateDir) throw new Error('the default engine cannot be moved without a place to record it');
      const before = { sessionsFramework: null as string | null, framework: null as string | null };
      const cfgRaw = readJson(path.join(d.stateDir, 'config.json'));
      if (isObj(cfgRaw)) {
        if (isObj(cfgRaw.sessions) && typeof cfgRaw.sessions.framework === 'string') before.sessionsFramework = cfgRaw.sessions.framework;
        if (typeof cfgRaw.framework === 'string') before.framework = cfgRaw.framework;
      }
      holdAgyDefaultBeforeRepoint(d.stateDir, { targetVersion, written: plan.to, before });
      writeAgyDefaultToConfig(d.stateDir, plan.to); // P16: sessions.framework, explicitly
      try {
        d.repointDefault(plan.to); // throws → UpdateChecker refuses the downgrade
      } catch (err) {
        restoreAgyDefaultAfterUpgrade(d.stateDir); // put config back; the hold is marked done
        throw err;
      }
      note(`Default engine moved from Antigravity to ${plan.to} before installing v${targetVersion}, which cannot run Antigravity.`);
      return null;
    }
    if (plan.kind === 'stay') {
      const message = `Antigravity is this agent's only engine and v${targetVersion} cannot run it; no crash, so staying on v${currentVersion}.`;
      note(message);
      return message;
    }
    const message = dropsPinsOnPeers
      ? `v${targetVersion} cannot run Antigravity and would drop this agent's Antigravity conversation settings on its other machines; reinstalling v${currentVersion} instead of rolling back.`
      : `Antigravity is this agent's only engine and v${targetVersion} cannot run it; reinstalling v${currentVersion} instead of rolling back.`;
    note(message);
    try { d.rollForward(currentVersion); } catch { /* @silent-fallback-ok: the caller's own notice covers a failed roll-forward */ }
    return message;
  };
}

// ── Round 8 (P9): an Antigravity-only agent that turns Antigravity off ────────

export const AGY_ONLY_MARKER_RELATIVE = 'state/antigravity-only-agent.json';
const agyOnlyMarkerPath = (stateDir: string) => path.join(stateDir, ...AGY_ONLY_MARKER_RELATIVE.split('/'));

export type AgyTurnOffVerdict =
  | { refuse: false }
  | { refuse: true; message: string; noticeSent: boolean };

export const AGY_TURNED_OFF_MESSAGE =
  'Antigravity was this agent\'s only engine and it has been turned off, so no engine remains and the agent is not starting new work. ' +
  'Its built-in safety replies still answer messages in the meantime. Turn Antigravity back on, or turn on another engine, and work resumes; nothing was moved to a different engine on its own.';

/**
 * P9: called before any work is started (sessions, jobs, reviews). While the
 * agent's enabled engines are exactly Antigravity, it remembers that. If that
 * agent then turns Antigravity off without turning another engine on, work is
 * REFUSED (never silently run on a default engine) and ONE notice is sent for
 * that turn-off; turning Antigravity back on, or another engine on, ends it.
 */
export function agyTurnOffGate(stateDir: string, enabledFrameworks: readonly string[] | null | undefined, notify: (message: string) => void): AgyTurnOffVerdict {
  const enabled = (enabledFrameworks ?? []).filter((f) => typeof f === 'string' && f.length > 0);
  const rawMarker = readJson(agyOnlyMarkerPath(stateDir));
  const marker: Record<string, unknown> = isObj(rawMarker) ? rawMarker : {};
  const wasAgyOnly = marker.agyOnly === true;
  if (antigravityIsOnlyEnabledFramework(enabled)) {
    if (!wasAgyOnly || marker.noticeSentAt != null) writeJsonAtomic(agyOnlyMarkerPath(stateDir), { agyOnly: true, since: new Date().toISOString(), noticeSentAt: null });
    return { refuse: false };
  }
  if (!wasAgyOnly) return { refuse: false };
  const others = enabled.filter((f) => f !== ANTIGRAVITY_CLI_FRAMEWORK);
  if (enabled.includes(ANTIGRAVITY_CLI_FRAMEWORK) || others.length > 0) {
    // The owner chose another engine (or Antigravity is back alongside one): not a silent fallback.
    writeJsonAtomic(agyOnlyMarkerPath(stateDir), { agyOnly: false, since: new Date().toISOString(), noticeSentAt: null });
    return { refuse: false };
  }
  let noticeSent = false;
  if (marker.noticeSentAt == null) {
    try { notify(AGY_TURNED_OFF_MESSAGE); noticeSent = true; } catch { noticeSent = false; } // @silent-fallback-ok — retried at the next refused start
    if (noticeSent) writeJsonAtomic(agyOnlyMarkerPath(stateDir), { ...marker, noticeSentAt: new Date().toISOString() });
  }
  return { refuse: true, message: AGY_TURNED_OFF_MESSAGE, noticeSent };
}
