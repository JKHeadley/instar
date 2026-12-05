/** Operation-scoped token readiness, never a portable human principal.
 * Spec: docs/specs/cross-machine-engine-token-write.md (Rules 28, 31, 89).
 */
import { randomBytes } from 'node:crypto';
import { verify } from './MachineIdentity.js';
import type { TopicOperatorStore } from '../users/TopicOperatorStore.js';
import type { MeshRpcClientResult } from './MeshRpcClient.js';

export const PROFILE_TOKEN_CHECK_TIMEOUT_MS = 5000;
export interface ProfileTokenScope { chatId: string; threadId: number }
export interface ProfileTokenCheckCommand {
  type: 'topic-profile-token-check';
  topicKey: string;
  scope: ProfileTokenScope;
  challenge: string;
}
interface Answer {
  requester: string;
  responder: string;
  topicKey: string;
  scope: ProfileTokenScope;
  challenge: string;
  present: boolean;
  signature: string;
}

function validTopic(key: unknown): key is string {
  return typeof key === 'string' && /^[1-9][0-9]{0,15}$/.test(key) && Number.isSafeInteger(Number(key));
}
function sameScope(a: unknown, b: ProfileTokenScope): boolean {
  if (!a || typeof a !== 'object') return false;
  const s = a as ProfileTokenScope;
  return typeof s.chatId === 'string' && /^-?[1-9][0-9]*$/.test(s.chatId) && s.chatId === b.chatId
    && Number.isSafeInteger(s.threadId) && s.threadId > 0 && s.threadId === b.threadId;
}
function canonical(a: Omit<Answer, 'signature'>): string {
  return JSON.stringify(['instar-profile-token-check-v1', a.requester, a.responder,
    a.topicKey, a.scope.chatId, a.scope.threadId, a.challenge, a.present]);
}

/** Called only behind MeshRpcDispatcher's authenticated same-agent peer gate. */
export function createProfileTokenCheckHandler(deps: {
  selfMachineId: string;
  store: () => TopicOperatorStore | null;
  scope: (topicKey: string) => ProfileTokenScope | null;
  sign: (canonical: string) => string;
}) {
  return (command: ProfileTokenCheckCommand, authenticatedSender: string): Answer | { ok: false; reason: string } => {
    if (!validTopic(command.topicKey) || typeof command.challenge !== 'string'
      || !/^[a-f0-9]{64}$/.test(command.challenge)) return { ok: false, reason: 'malformed' };
    const scope = deps.scope(command.topicKey);
    if (!scope || !sameScope(command.scope, scope)) return { ok: false, reason: 'conversation-mismatch' };
    const store = deps.store();
    if (!store || store.everVerifiedOperatorUids() === null) return { ok: false, reason: 'operator-store-unavailable' };
    const answer: Omit<Answer, 'signature'> = {
      requester: authenticatedSender, responder: deps.selfMachineId,
      topicKey: command.topicKey, scope, challenge: command.challenge,
      present: store.getOperator(command.topicKey) !== null,
    };
    return { ...answer, signature: deps.sign(canonical(answer)) };
  };
}

export interface RemoteProfileTokenCheckDeps {
  selfMachineId: () => string | null;
  store: () => TopicOperatorStore | null;
  scope: (topicKey: string) => ProfileTokenScope | null;
  peers: () => string[];
  /** Must return null for inactive or revoked peers; read again after the RPC. */
  publicKey: (machineId: string) => string | null;
  read: (machineId: string, command: ProfileTokenCheckCommand, timeoutMs: number) => Promise<MeshRpcClientResult>;
  log?: (message: string) => void;
}

/** A fresh signed fact for this token operation only. Never writes an identity store. */
export async function remoteProfileTokenOperatorBound(deps: RemoteProfileTokenCheckDeps, topicKey: string): Promise<boolean> {
  try {
    if (!validTopic(topicKey)) return false;
    const local = deps.store();
    const localAbsent = () => local !== null && local.everVerifiedOperatorUids() !== null && local.getBinding(topicKey) === null;
    if (!localAbsent()) return false;
    const requester = deps.selfMachineId();
    const scope = deps.scope(topicKey);
    if (!requester || !scope) return false;
    const challenge = randomBytes(32).toString('hex');
    const command: ProfileTokenCheckCommand = { type: 'topic-profile-token-check', topicKey, scope, challenge };
    const started = performance.now();
    const answer = await Promise.any([...new Set(deps.peers())].filter(p => p !== requester).map(async responder => {
      try {
        if (!deps.publicKey(responder)) return false;
        const result = await deps.read(responder, command, PROFILE_TOKEN_CHECK_TIMEOUT_MS);
        const a = result.result as Partial<Answer> | null | undefined;
        if (!result.ok || !a || a.present !== true || a.requester !== requester || a.responder !== responder
          || a.topicKey !== topicKey || a.challenge !== challenge || !sameScope(a.scope, scope)
          || typeof a.signature !== 'string' || a.signature.length > 256) return false;
        const key = deps.publicKey(responder);
        return key !== null && verify(canonical(a as Answer), a.signature, key) ? { responder, key } : false;
      } catch {
        // @silent-fallback-ok: an unreachable/old/invalid peer contributes no permission.
        return false;
      }
    }).map(pending => pending.then(result => {
      if (result === false) throw new Error('no-verifiable-binding');
      return result;
    })));
    // No cached permission survives a delayed reply, namespace change or local assertion.
    return performance.now() - started <= PROFILE_TOKEN_CHECK_TIMEOUT_MS
      && deps.selfMachineId() === requester && localAbsent() && sameScope(deps.scope(topicKey), scope)
      && deps.publicKey(answer.responder) === answer.key;
  } catch {
    // @silent-fallback-ok: a broken identity/transport dependency refuses this mutation.
    deps.log?.('Remote profile token check unavailable; no remote permission accepted.');
    return false;
  }
}
