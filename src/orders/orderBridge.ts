/**
 * OrdersBridge — the late-bound seam between the server boot and the order
 * routes (docs/specs/orders-come-back.md).
 *
 * The boot owns the mesh client and the topic start path; the routes own the
 * order service. The boot creates one bridge, fills `forward` and
 * `startConversation`, and passes it to the server; the routes fill
 * `applyForwarded`, which the `order-write` mesh handler calls.
 */
import { conversationKeys, type ConversationKeys } from '../core/conversationKeys.js';
import { isSameOrInsideDir } from '../core/pathContainment.js';
import type { OrderWritePayload, ForwardOutcome } from './OrderService.js';

export interface OrdersBridge {
  forward?: (machineId: string, payload: OrderWritePayload) => Promise<ForwardOutcome>;
  pickupTarget?: PickupResolver;
  startConversation?: StartConversation;
  applyForwarded?: (payload: OrderWritePayload) => Promise<ForwardOutcome>;
}

/** Start a stopped conversation's session with the order as its brief. `since` is when the order was given. */
export type StartConversation = (conversationKey: string, brief: string, opts?: { since?: string }) => Promise<{ started: boolean; reason: string }>;

export function createOrdersBridge(): OrdersBridge {
  return {};
}

/**
 * Read a mesh reply as a forward outcome. A missing verb, a version-fence
 * refusal, a missing route or a disabled feature on the holder is
 * `unreachable`, so the caller stores the write locally and the holder adopts
 * it later; a refusal from the order store itself is passed back.
 */
export function readOrderWriteReply(reply: unknown): ForwardOutcome {
  if (!reply || typeof reply !== 'object') return { kind: 'unreachable', reason: 'no reply' };
  const r = reply as { ok?: unknown; result?: unknown; reason?: unknown; error?: unknown };
  const result = (r.result && typeof r.result === 'object' ? r.result : r) as { kind?: unknown; block?: unknown; code?: unknown; message?: unknown; status?: unknown };
  if (result.kind === 'applied' && result.block && typeof result.block === 'object') {
    return { kind: 'applied', block: result.block as never };
  }
  if (result.kind === 'refused' && typeof result.code === 'string') {
    return { kind: 'refused', code: result.code, message: typeof result.message === 'string' ? result.message : result.code, status: typeof result.status === 'number' ? result.status : 400 };
  }
  const reason = typeof r.reason === 'string' ? r.reason : typeof r.error === 'string' ? r.error : 'unreadable reply';
  return { kind: 'unreachable', reason };
}

/** What a `start` of a Telegram topic answered, as a plain reason for the issuer's list. */
export type TopicClaim = 'claimed' | 'already-owned' | 'in-flight' | 'owned-elsewhere' | 'lost' | 'dark' | 'error' | 'unwired';

export function claimAllowsStart(claim: TopicClaim): boolean {
  return claim === 'claimed' || claim === 'already-owned' || claim === 'dark' || claim === 'unwired';
}

// Only an existing, visible conversation may supply these reads. Never mint an
// identity from the address on an order or a promise.
export interface PickupTarget {
  starting?(): boolean;
  session(): string | null;
  stopped(since: string): boolean | 'unknown';
  standDown(): string | null;
  bindingMatches(): boolean;
  claim(): TopicClaim;
  spawn(notice: string, recheck: () => boolean, pickupStopped: () => boolean): Promise<boolean>;
}
export type PickupResolver = (key: ConversationKeys) => PickupTarget | null;

export interface TopicStartDeps {
  pickupTarget?: PickupResolver;
  probeSession?: (name: string) => Promise<boolean | 'indeterminate'>;
  telegramAvailable?: boolean;
  /** The session registered for the topic, if any (live or dead). */
  sessionForTopic: (topicId: number) => string | null;
  isAlive: (session: string) => boolean;
  claim: (topicId: number) => TopicClaim;
  /** true when the operator stopped the topic (or all autonomous work) after `sinceIso`; 'unknown'
   *  when the stop record cannot be read here (then nothing starts: an unreadable stop is never
   *  read as "not stopped"). */
  operatorStoppedSince?: (topicId: number, sinceIso: string) => boolean | 'unknown';
  /** A reason when the Chief of Staff stood the topic down, else null. */
  standDown?: (topicId: number) => string | null;
  /** False when the topic is bound to a project this server does not run. */
  bindingMatches?: (topicId: number) => boolean;
  /** Restart a registered dead session. Must not post anything to the person. */
  respawn: (session: string, topicId: number, brief: string, pickupStopped: () => boolean) => Promise<void>;
  /** Start a new session for a topic that never had one. */
  spawn: (topicId: number, brief: string, pickupStopped: () => boolean) => Promise<void>;
}

/**
 * The shared silent start for a promise or an overdue order (docs/specs/orders-come-back.md,
 * "Pickup, not only listing"). It follows the autonomous wake sequence: a live
 * session is never doubled, a topic another machine owns is never started here,
 * and the reality checks the resume queue applies (operator stop, stand-down,
 * project binding) refuse with a reason the issuer's list shows.
 */
export function buildTopicStartPath(d: TopicStartDeps): StartConversation {
  return async (conversationKey, brief, opts) => {
    const m = /^telegram:([1-9]\d{0,15})$/.exec(conversationKey);
    const ref = m ? null : conversationKeys(conversationKey);
    if (m ? d.telegramAvailable === false : !ref || ref.kind === 'telegram' || !d.pickupTarget) {
      return { started: false, reason: 'no start path for this conversation kind' };
    }
    const topicId = m ? Number(m[1]) : 0;
    try {
      const target = ref && d.pickupTarget?.(ref);
      if (ref && !target) return { started: false, reason: 'conversation unavailable' };
      if (target?.starting?.()) return { started: false, reason: 'a session is already starting for it' };
      const live = target ? target.session() : d.sessionForTopic(topicId);
      if (live) {
        const alive = target && d.probeSession ? await d.probeSession(live) : d.isAlive(live);
        if (alive === 'indeterminate') return { started: false, reason: 'session status is unknown' };
        if (alive) return { started: false, reason: 'a session is already running for it' };
      }
      const decision = new Date().toISOString();
      const since = opts?.since;
      if (target || since) {
        const stopped = target ? target.stopped(since ?? '') : d.operatorStoppedSince?.(topicId, since ?? '');
        if (stopped === 'unknown') return { started: false, reason: "the operator's stop record could not be read on this machine" };
        if (stopped) return { started: false, reason: 'the operator stopped this conversation after the order was given' };
      }
      const sd = target ? target.standDown() : d.standDown?.(topicId) ?? null;
      if (sd) return { started: false, reason: `the Chief of Staff stood this conversation down (${sd})` };
      if (target ? !target.bindingMatches() : d.bindingMatches && !d.bindingMatches(topicId)) return { started: false, reason: 'the conversation is bound to another project' };
      const claim = target ? target.claim() : d.claim(topicId);
      if (!claimAllowsStart(claim)) return { started: false, reason: `the conversation's ownership answered ${claim}` };
      // Only a confirmed stop since this decision cancels a newly created session.
      const pickupStopped = () => {
        const stop = target ? target.stopped(decision) : d.operatorStoppedSince?.(topicId, decision);
        return stop === true;
      };
      if (target && ref) {
        // The app start can wait for a message or a memory check under its lock.
        const recheck = () => {
          const current = d.pickupTarget?.(ref);
          if (!current || current.starting?.()) return false;
          const name = current.session();
          return (!name || !d.isAlive(name)) && current.stopped(opts?.since ?? '') === false
            && current.standDown() === null && current.bindingMatches() && claimAllowsStart(current.claim());
        };
        const started = await target.spawn(`Internal notice. Write nothing in the conversation because of this.\n${brief}`, recheck, pickupStopped);
        return { started, reason: started ? 'started its session' : 'the conversation declined the start' };
      }
      if (live) {
        await d.respawn(live, topicId, brief, pickupStopped);
        return { started: true, reason: 'restarted its session' };
      }
      await d.spawn(topicId, brief, pickupStopped);
      return { started: true, reason: 'started its session' };
    } catch (err) {
      if ((err as NodeJS.ErrnoException | null)?.code === 'PICKUP_STOPPED') return { started: false, reason: 'the operator stopped this conversation during startup' };
      if (ref) {
        // Exception messages and stacks can include the brief or session name.
        const code = (err as NodeJS.ErrnoException | null)?.code;
        const failure = code && ['ENOENT', 'EACCES', 'ETIMEDOUT', 'ECONNREFUSED', 'EAGAIN', 'ENOMEM', 'ENOSPC'].includes(code) ? code
          : err instanceof TypeError ? 'TypeError' : err instanceof RangeError ? 'RangeError' : 'Error';
        console.error(`[pickup] ${ref.kind} conversation check or start failed (${failure}).`);
        return { started: false, reason: 'a conversation check or start failed' };
      }
      return { started: false, reason: `the start failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  };
}

export { isSameOrInsideDir };

/**
 * The start path's project check: a topic bound to a project directory is started
 * only by the agent running in that project or a project nested inside it; an
 * unbound topic (no binding, or a binding with no directory) runs in this project.
 */
export function buildBindingMatches(d: {
  projectDir: string;
  loadBindings: () => Record<string, { projectDir?: string }> | undefined;
}): (topicId: number) => boolean {
  return (topicId) => {
    const binding = d.loadBindings()?.[String(topicId)];
    if (!binding?.projectDir) return true;
    return isSameOrInsideDir(d.projectDir, binding.projectDir);
  };
}

