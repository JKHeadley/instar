import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { TopicProfileStore } from '../../src/core/TopicProfileStore.js';
import { TopicProfileResolver } from '../../src/core/TopicProfileResolver.js';
import { TopicProfileWriteSurface } from '../../src/core/topicProfileWriteSurface.js';
import { ProfileConfirmSlots } from '../../src/core/topicProfileIngress.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { sign, verify } from '../../src/core/MachineIdentity.js';
import { createProfileTokenCheckHandler, remoteProfileTokenOperatorBound, type ProfileTokenCheckCommand } from '../../src/core/topicProfileTokenCheck.js';
import { createMockSessionManager } from './setup.js';
import { machineKeys, TOKEN_SCOPE } from './profileTokenCheck.js';
import type { InstarConfig } from '../../src/core/types.js';

export const PROFILE_TEST_AUTH = 'fixture-profile-token-auth';
/** Production-shaped late binding: both stores and the dispatcher are owned by real AgentServers. */
export function profileTokenServers(root: string) {
  const aKey = machineKeys(); const bKey = machineKeys();
  let source: AgentServer; let target: AgentServer;
  let reachable = true;
  const respawns: string[] = [];
  const seen = new Set<string>();
  const handler = createProfileTokenCheckHandler({ selfMachineId: 'A', store: () => source?.getTopicOperatorStore() ?? null, scope: () => TOKEN_SCOPE, sign: c => sign(c, aKey.privateKey) });
  const dispatcher = new MeshRpcDispatcher({
    verify: { selfMachineId: 'A', now: Date.now, isRegisteredPeer: id => id === 'B', seenNonce: (_s, n) => seen.has(n), verify: (c, s, id) => id === 'B' && verify(c, s, bKey.publicKey) },
    rbac: { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null }, recordNonce: (_s, n) => { seen.add(n); },
    handlers: { 'topic-profile-token-check': (cmd, sender) => handler(cmd as ProfileTokenCheckCommand, sender) },
  });
  let sourceUrl = '';
  const client = new MeshRpcClient({ selfMachineId: 'B', sign: c => sign(c, bKey.privateKey), nonce: randomUUID });
  const make = (machine: string, mesh?: MeshRpcDispatcher) => {
    const stateDir = path.join(root, machine, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    const config = { projectName: 'profile-token-fixture', projectDir: path.join(root, machine), stateDir, port: 0, authToken: PROFILE_TEST_AUTH } as InstarConfig;
    const store = new TopicProfileStore({ stateFilePath: path.join(stateDir, 'state', 'topic-profiles.json'), isDryRun: () => true });
    const resolver = new TopicProfileResolver({ store, defaultFramework: () => 'claude-code', configTopicFrameworks: () => ({}), configProfileDefaults: () => ({}), frameworkDefaultModels: () => ({}), tierEscalationConfig: () => undefined, localModelBinding: () => null, frameworkBinaryPath: () => process.execPath, codexModelSupported: () => true });
    let server: AgentServer;
    const surface = new TopicProfileWriteSurface({
      store, resolver, regime: () => ({ enabled: false, dryRun: true }),
      boundOperator: key => server?.getTopicOperatorStore()?.getOperator(key) ?? null,
      remoteTokenOperatorBound: key => remoteProfileTokenOperatorBound({
        selfMachineId: () => machine, store: () => server?.getTopicOperatorStore() ?? null, scope: () => TOKEN_SCOPE,
        peers: () => machine === 'B' ? ['A'] : [], publicKey: id => id === 'A' ? aKey.publicKey : null,
        read: (id, command, timeoutMs) => {
          if (!reachable) return Promise.reject(new Error('record holder offline'));
          return client.send({ machineId: id, url: sourceUrl }, command, 0, { timeoutMs });
        },
      }, key),
      localModelBinding: () => null, legacyFrameworkRespawn: async key => { respawns.push(`${machine}:${key}`); return { respawned: true }; },
      disclose: async () => {}, audit: () => 'fixture-audit',
    });
    server = new AgentServer({ config, state: new StateManager(stateDir), sessionManager: createMockSessionManager() as never,
      topicProfile: { store, resolver, surface, confirmSlots: new ProfileConfirmSlots({ ttlMs: () => 300000 }) }, meshRpcDispatcher: mesh });
    return { server, store, config };
  };
  const a = make('A', dispatcher); source = a.server;
  const b = make('B'); target = b.server;
  return { source, target, a, b, respawns, dispatcher,
    setSourceUrl: (url: string) => { sourceUrl = url; }, offline: () => { reachable = false; } };
}
