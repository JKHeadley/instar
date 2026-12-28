// Run in a child so an unhandled second error cannot bring down the test runner.
import { generateKeyPairSync } from 'node:crypto';
import { EventEmitter, errorMonitor, once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import ssh2 from 'ssh2';
import { MachineSshIdentity } from '../../src/core/MachineSshIdentity.js';
import { MutualSshVerifier } from '../../src/core/MutualSshVerifier.js';
import { StandingSshVerifier } from '../../src/core/StandingSshVerifier.js';
import { RecoveryClient } from '../../src/recovery/RecoveryClient.js';

const [kind, root] = process.argv.slice(-2);
const keys = new MachineSshIdentity(root, 'agent', 'client').ensure();
const host = '127.0.0.1';
const server = createServer(socket => socket.resume());
server.listen(0, host);
await once(server, 'listening');
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Missing test port');
const port = address.port;

// Shorten only the handshake deadline in this process. errorMonitor observes
// errors without consuming them, so an absent error listener is still fatal.
const errors: string[] = [];
const connect = ssh2.Client.prototype.connect;
let closed!: () => void;
const close = new Promise<void>(resolve => { closed = resolve; });
ssh2.Client.prototype.connect = function (config) {
  (this as EventEmitter).on(errorMonitor, (error: Error) => errors.push(error.message));
  this.once('close', closed);
  return connect.call(this, { ...config, readyTimeout: 400 });
};
process.once('uncaughtException', error => {
  console.error('Uncaught SSH error:', error.message);
  process.exit(1);
});

const common = { host, port, username: 'test', clientPrivateKeyPath: keys.clientPrivateKeyPath };
const peer = { sourceMachineId: 'source', targetMachineId: 'target', pairingEpoch: 1 };
async function attempt() {
  switch (kind) {
    case 'standing':
      return new StandingSshVerifier().probe({ ...common, hostPublicKey: keys.hostPublicKey });
    case 'mutual':
      return new MutualSshVerifier().probe({
        ...common, ...peer, targetHostPublicKey: keys.hostPublicKey, endpointId: 'endpoint',
        observerBootId: 'boot', sourceClientKeyGeneration: 1, targetHostKeyGeneration: 1,
        expectedMachineFingerprint: 'unused', expectedSourceClientKeyFingerprint: 'unused',
        verifyMachineResponse: () => false,
      });
    case 'recovery':
      return new RecoveryClient({
        ...peer, agentId: 'agent', bootId: 'boot', generation: 1,
        sshSigningPrivateKey: generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
        relaySigningPrivateKey: '', targetSshPublicKey: '', targetRelayPublicKey: '', relayUrl: '',
        ssh: { host, port, username: 'test', privateKey: readFileSync(keys.clientPrivateKeyPath, 'utf8'), hostFingerprint: 'unused' },
      }).discover('ssh');
    default: throw new Error('Unknown client');
  }
}
const result = await attempt().then(() => 'unexpected success', (error: Error) => error.message);
await close;
server.close();
console.log(JSON.stringify({ result, errors }));
