/**
 * Threadline Client — Client-side modules for relay communication.
 */

export { MessageEncryptor, computeFingerprint, edPrivateToX25519, deriveX25519PublicKey } from './MessageEncryptor.js';
export type { PlaintextMessage } from './MessageEncryptor.js';

export { IdentityManager } from './IdentityManager.js';
export type { IdentityInfo } from './IdentityManager.js';

export { RelayClient } from './RelayClient.js';
export type { RelayClientEvents, RelayClientOptions } from './RelayClient.js';
export { createPolicyRelayPredicate, createRelayPolicyWatcher, RelayWithheldByPolicyError, isRelayWithheldByPolicyError, RELAY_WITHHELD_BY_POLICY } from './relayPolicyGate.js';
export type { RelayAcquireGate, RelayPolicyWatcher } from './relayPolicyGate.js';

export { ThreadlineClient } from './ThreadlineClient.js';
export type {
  ThreadlineClientConfig,
  KnownAgent,
  ReceivedMessage,
} from './ThreadlineClient.js';

export { RegistryRestClient } from './RegistryRestClient.js';
export type { RegistryRestClientConfig } from './RegistryRestClient.js';
