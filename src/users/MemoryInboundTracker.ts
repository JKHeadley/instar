/**
 * MemoryInboundTracker — the step every inbound message takes before routing.
 * Spec: docs/specs/memory-privacy.md §1, §3.
 *
 * Records who spoke and where, re-checks a shared place's readers, and ends any
 * session whose audience no longer matches BEFORE the message reaches it, so a
 * session holding wider memory never answers a new reader.
 */

import type { SessionPlaceInput } from './MemoryPrivacy.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { audienceKey, OPERATOR_PERSON_ID, type MemoryPrivacy } from './MemoryPrivacy.js';
import { isScopedAudience } from './MemoryAudience.js';
import type { MemoryBlocker, MemoryPrivacyRecovery } from './MemoryPrivacyRecovery.js';

export interface InboundFacts {
  /** The session's place, when it is more than `placeKey`: a Telegram topic may have its own (team-roles-and-access §3.5). */
  placeInput?: SessionPlaceInput;
  placeKey: string;
  placeKind: 'private' | 'shared';
  /** Verified sender: `user:<id>` when resolved, else `<platform>:<id>`. Null when unverified. */
  senderKey: string | null;
  personId: string | null;
  /** Shared places: a fresh count of human readers. Null or a throw means unknown, so shared. */
  readerCount?: () => Promise<number | null>;
  /** Telegram supplies a separate authoritative check of the configured owner's membership. */
  verifiedTelegramOwner?: () => Promise<number | false | null>;
  /** A live Telegram sender whose verified ID differs from the forum owner's ID. */
  telegramNonOwnerReader?: boolean;
  /** This channel cannot reply from inside the boundary (iMessage). */
  scopedUnsupported?: boolean;
  /** The live session serving this place, by its tmux name, if any. */
  liveSession?: () => string | null | undefined;
}

export interface MemoryInboundDeps {
  privacy: MemoryPrivacy;
  retireSessions: () => Promise<string[]>;
  /** End this session unless its audience matches. False means it survived, so do not deliver. */
  retireSessionUnlessAudience: (tmuxSession: string, audience: string) => Promise<boolean>;
  sandboxReady: () => boolean;
  /** Framework new sessions would use. */
  framework: () => string;
  /** The owner's way out of the fixed reply. */
  recovery?: MemoryPrivacyRecovery;
  /**
   * Told about every verified sender, whatever the privacy setting (team-roles-and-access §3.10).
   * A record only: it must not throw, and nothing here depends on it.
   */
  onSender?: (senderKey: string) => void;
}

export type InboundVerdict = 'deliver' | 'unavailable';

/** The fixed reply when a session cannot run inside the boundary. Never run it unprotected. */
export const MEMORY_PRIVACY_UNAVAILABLE_REPLY =
  "I can't reply here yet: private memory isn't set up on this agent. Please ask the agent's owner to finish that setup.";

/** A shared place sees this instead of the cause; the cause goes to the owner privately. */
export const MEMORY_PRIVACY_OWNER_CHANNEL_REPLY =
  "I can't reply here yet. I've sent you the reason and the fix in a private message.";

/** Nothing is wrong with private memory, as on a session that could not be reset. */
export const MEMORY_PRIVACY_RETRY_REPLY = "I can't reply yet. Please try again in a minute.";

/** Sends to the owner's private chat. False or a throw means it did not go. */
export type SendOwnerPrivately = (text: string) => Promise<boolean>;

export class MemoryInboundTracker {
  private readonly readerRevisions = new Map<string, number>();
  private readonly lastReaderCheck = new Map<string, { version: number; at: number }>();

  constructor(private readonly deps: MemoryInboundDeps) {}

  private beginReaderCheck(placeKey: string): number {
    const revision = (this.readerRevisions.get(placeKey) ?? 0) + 1;
    this.readerRevisions.set(placeKey, revision);
    return revision;
  }

  private acceptReaderCheck(placeKey: string, version: number): boolean {
    if (version < (this.lastReaderCheck.get(placeKey)?.version ?? 0)) return false;
    this.lastReaderCheck.set(placeKey, { version, at: Date.now() });
    return true;
  }

  async refreshTelegramReaders(
    placeInput: SessionPlaceInput,
    placeKey: string,
    countReaders: () => Promise<number | null>,
    verifiedTelegramOwner: () => Promise<number | false | null>,
  ): Promise<void> {
    const { privacy } = this.deps;
    if (!privacy.enabled) return;
    if (privacy.placeFor(placeInput, null).kind !== 'shared') return;
    // Upgrade-time confirmation predates live reader proof, so it cannot exempt a
    // Telegram forum from the launch check. It is dropped only by a check that returns
    // a count: a failed or unclear check (a machine that cannot reach Telegram) is no
    // evidence of a new reader, and dropping on it retired every session in the forum.
    const legacyConfirmation = privacy.hasGroupConfirmation(placeKey);
    const place = privacy.placeFor(placeInput, null);
    if (place.kind !== 'shared'
      || (!legacyConfirmation && place.soleReaderId && !privacy.isConfiguredPrivateGroup(placeKey))) return;
    // An inbound check just before this spawn satisfies the startup recheck.
    if (Date.now() - (this.lastReaderCheck.get(placeKey)?.at ?? 0) < 1_000) return;

    const revision = this.beginReaderCheck(placeKey);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        (async () => {
          const count = await countReaders();
          const owner = count === 1 ? await verifiedTelegramOwner() : null;
          return { count, owner };
        })(),
        new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 5_000); }),
      ]);
      if (!result || result.count === null) return;
      const owner = typeof result.owner === 'number' ? privacy.telegramOwnerPersonId(result.owner) : null;
      const ownerAbsent = result.count === 1 && result.owner === false;
      // An inconclusive newer check cannot discard a conclusive older conflict.
      if ((result.count === 1 && !owner && !ownerAbsent) || !this.acceptReaderCheck(placeKey, revision)) return;
      const droppedLegacyConfirmation = legacyConfirmation && privacy.dropGroupConfirmation(placeKey);
      const configuredChanged = privacy.recordPrivateGroupReaderCount(placeKey, ownerAbsent ? 2 : result.count);
      const baselineChanged = privacy.groupGainedReaders(placeKey, result.count);
      const proofChanged = privacy.recordSoleReader(placeKey, owner);
      if (droppedLegacyConfirmation || configuredChanged || baselineChanged || proofChanged) {
        await this.deps.retireSessions();
      }
    } catch (err) {
      // @silent-fallback-ok — a failed recheck cannot create proof or erase a prior conflict.
      console.warn('[memory-privacy] Telegram launch reader check failed', err instanceof Error ? err.name : 'unknown error');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * What the place sees after an 'unavailable' verdict, sending the owner the cause and
   * link first when it should. Only the owner hears the cause, and only in private: it
   * names paths and a link, and a shared place has other readers. The channel only
   * claims a message that went.
   */
  async refuse(facts: InboundFacts, sendOwnerPrivately?: SendOwnerPrivately): Promise<string> {
    const { privacy, recovery } = this.deps;
    const owner = privacy.isOwnerSender(facts.senderKey, facts.personId);
    // Locking the owner out is the harm; anyone else refused is the boundary doing its job.
    featureEvidence.record('memoryPrivacy', owner
      ? { kind: 'error', reason: 'owner refused' }
      : { kind: 'held', reason: 'person refused' });
    if (!recovery || !owner) return MEMORY_PRIVACY_UNAVAILABLE_REPLY;
    // The owner's own private chat needs no boundary, so private memory is not the cause.
    const audience = privacy.audienceFor(privacy.placeFor(facts.placeInput ?? { memoryPlaceKey: facts.placeKey }, null));
    if (!isScopedAudience(audience)) return MEMORY_PRIVACY_RETRY_REPLY;
    const blocker: MemoryBlocker | undefined = this.deps.framework() !== 'claude-code' ? 'framework' : undefined;
    if (!recovery.hasCause(blocker)) return MEMORY_PRIVACY_RETRY_REPLY;
    if (!sendOwnerPrivately) return MEMORY_PRIVACY_UNAVAILABLE_REPLY;
    if (recovery.noticeIsRecent()) return MEMORY_PRIVACY_OWNER_CHANNEL_REPLY;
    try {
      if (await sendOwnerPrivately(recovery.ownerMessage(blocker))) {
        recovery.markNoticeSent();
        return MEMORY_PRIVACY_OWNER_CHANNEL_REPLY;
      }
    } catch (err) {
      console.warn(`[memory-privacy] owner message failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return MEMORY_PRIVACY_UNAVAILABLE_REPLY;
  }

  async onInbound(facts: InboundFacts): Promise<InboundVerdict> {
    const { privacy } = this.deps;
    if (facts.senderKey) this.deps.onSender?.(facts.senderKey);
    if (!privacy.enabled) return 'deliver';

    privacy.establishBaseline();
    if (facts.senderKey) privacy.observeSender(facts.senderKey);
    const flipped = privacy.takeFlip();
    const personId = facts.personId ?? (privacy.isOperator(facts.senderKey) ? OPERATOR_PERSON_ID : null);
    privacy.recordPlace(facts.placeKey, facts.placeKind, facts.placeKind === 'private' ? personId : null);

    let readersChanged = false;
    if (facts.placeKind === 'shared') {
      const revision = this.beginReaderCheck(facts.placeKey);
      const differentReader = facts.telegramNonOwnerReader === true;
      let count: number | null = null;
      let countFailed = false;
      if (!differentReader) {
        try {
          count = (await facts.readerCount?.()) ?? null;
        } catch {
          // @silent-fallback-ok — a failed check cannot renew proof or erase a known conflict.
          countFailed = true;
        }
      }
      let owner: string | null = null;
      let ownerAbsent = false;
      if (count === 1 && facts.verifiedTelegramOwner && !differentReader) {
        try {
          const verified = await facts.verifiedTelegramOwner();
          ownerAbsent = verified === false;
          if (typeof verified === 'number') owner = privacy.telegramOwnerPersonId(verified);
        } catch { /* @silent-fallback-ok — a failed owner check cannot renew the one-reader proof. */ }
      }
      const contradicted = differentReader || ownerAbsent;
      const conclusive = contradicted || (count !== null && (count !== 1 || !facts.verifiedTelegramOwner || owner !== null));
      const fresh = conclusive && this.acceptReaderCheck(facts.placeKey, revision);
      if (fresh) {
        readersChanged = privacy.recordPrivateGroupReaderCount(facts.placeKey, contradicted ? 2 : count);
        readersChanged = privacy.groupGainedReaders(facts.placeKey, count) || readersChanged;
      }
      if (facts.verifiedTelegramOwner || (facts.senderKey && !privacy.isOperator(facts.senderKey))) {
        readersChanged = privacy.dropGroupConfirmation(facts.placeKey) || readersChanged;
      }
      const sole = contradicted || count !== 1 ? null
        : facts.verifiedTelegramOwner ? owner : personId ?? (privacy.isMultiPerson() ? null : 'sole-reader');
      // An unknown count clears the proof only when a verified sender other than the owner wrote
      // here, resolved to a person or not: their message is direct proof of a second reader
      // (CMT-2851). A message with no verified sender (unverified or agent-originated) is no
      // evidence of a new reader; clearing on it retired every owner-audience session in the place.
      const otherReader = !!facts.senderKey && !privacy.isOwnerSender(facts.senderKey, facts.personId);
      const clearOtherProof = !facts.verifiedTelegramOwner && count === null && !countFailed && otherReader
        && this.acceptReaderCheck(facts.placeKey, revision);
      if (fresh || clearOtherProof) readersChanged = privacy.recordSoleReader(facts.placeKey, sole) || readersChanged;
    }

    if (flipped || readersChanged) {
      // Name what retired the sessions and who wrote, never the sender's id (CMT-2851).
      const senderClass = !facts.senderKey ? 'unverified'
        : privacy.isOwnerSender(facts.senderKey, facts.personId) ? 'owner'
          : facts.personId !== null ? 'other-person' : 'unresolved';
      console.log(`[memory-privacy] retiring sessions: trigger=${flipped ? 'became-multi-person' : 'readers-changed'} place=${facts.placeKind} sender=${senderClass}`);
      await this.deps.retireSessions();
    }

    const audience = privacy.audienceFor(privacy.placeFor(facts.placeInput ?? { memoryPlaceKey: facts.placeKey }, null));
    // Whatever started this session, it must match before this message reaches it: this
    // covers sessions from before an update, a restart, and a place that lost its proof.
    const live = facts.liveSession?.();
    if (live && !(await this.deps.retireSessionUnlessAudience(live, audienceKey(audience)))) return 'unavailable';

    if (isScopedAudience(audience) && (facts.scopedUnsupported || this.deps.framework() !== 'claude-code' || !this.deps.sandboxReady())) {
      return 'unavailable';
    }
    return 'deliver';
  }
}
