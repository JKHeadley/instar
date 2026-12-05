import { generateKeyPairSync, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sign, verify } from '../../src/core/MachineIdentity.js';
import type { MeshRpcClientDeps } from '../../src/core/MeshRpcClient.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { TopicOperatorStore } from '../../src/users/TopicOperatorStore.js';
import { createProfileTokenCheckHandler, remoteProfileTokenOperatorBound, type ProfileTokenCheckCommand, type RemoteProfileTokenCheckDeps } from '../../src/core/topicProfileTokenCheck.js';

export const TOPIC_KEY = '19437';
export const TOKEN_SCOPE = { chatId: '-100777000', threadId: 19437 };
export function machineKeys() {
  return generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
}
export function bindFixtureOperator(store: TopicOperatorStore, key = TOPIC_KEY, uid = '77001') {
  return store.setAuthenticatedOperator(key, { platform: 'telegram', uid, displayName: 'Fixture Operator' }, {
    kind: 'authenticated-inbound', ingress: 'telegram-polling', authorization: 'telegram-is-authorized-sender', senderUid: uid, messageId: 'fixture-message-1',
  });
}
export function tokenCheckFixture(root: string) {
  const a = machineKeys(); const b = machineKeys();
  const stateA = path.join(root, 'a'); const stateB = path.join(root, 'b');
  fs.mkdirSync(stateA, { recursive: true }); fs.mkdirSync(stateB, { recursive: true });
  const source = new TopicOperatorStore(stateA); const target = new TopicOperatorStore(stateB);
  const handler = createProfileTokenCheckHandler({ selfMachineId: 'A', store: () => source, scope: () => TOKEN_SCOPE, sign: c => sign(c, a.privateKey) });
  let active = true;
  let read: RemoteProfileTokenCheckDeps['read'] = async (_machine: string, command: ProfileTokenCheckCommand, _timeout: number) => ({ status: 200, ok: true, result: handler(command, 'B') });
  const deps = {
    selfMachineId: () => 'B', store: () => target, scope: () => TOKEN_SCOPE,
    peers: () => ['A'], publicKey: (machine: string) => active && machine === 'A' ? a.publicKey : null,
    read: (machine: string, command: ProfileTokenCheckCommand, timeout: number) => read(machine, command, timeout),
  };
  const seen = new Set<string>();
  const dispatcher = new MeshRpcDispatcher({
    verify: { selfMachineId: 'A', now: () => Date.now(), isRegisteredPeer: id => id === 'B', seenNonce: (_id, nonce) => seen.has(nonce), verify: (c, s, id) => id === 'B' && verify(c, s, b.publicKey) },
    rbac: { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null },
    recordNonce: (_id, nonce) => { seen.add(nonce); },
    handlers: { 'topic-profile-token-check': (command, sender) => handler(command as ProfileTokenCheckCommand, sender) },
  });
  const client = (url: string, fetchFn?: MeshRpcClientDeps['fetchFn']) => new MeshRpcClient({ selfMachineId: 'B', sign: c => sign(c, b.privateKey), nonce: randomUUID, fetchFn: fetchFn ?? (async (_url, init) => fetch(url + '/mesh/rpc', init)) });
  return { source, target, stateA, stateB, handler, dispatcher, client, deps,
    check: () => remoteProfileTokenOperatorBound(deps, TOPIC_KEY),
    setRead: (fn: typeof read) => { read = fn; }, revoke: () => { active = false; } };
}
