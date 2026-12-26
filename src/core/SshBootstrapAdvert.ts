import { createHash } from 'node:crypto';
import net from 'node:net';
import ssh2 from 'ssh2';
// `ssh2` is CommonJS — named esm imports throw at load. Destructure at runtime.
const { utils } = ssh2;

export interface SshBootstrapAdvert {
  machineId: string;
  agentId: string;
  pairingEpoch: number;
  observerBootId: string;
  clientKeyGeneration: number;
  hostKeyGeneration: number;
  clientPublicKey: string;
  sshHostPublicKeys: string[];
  endpoints: Array<{ host: string; port: number; source: 'tailscale' | 'lan' | 'configured' }>;
  standingSsh?: { host: string; port: number; username: string; hostPublicKey: string };
  issuedAt: string;
  expiresAt: string;
  hostKeyTransitionSignature?: string;
  /** The other end's own current values, signed back: proof that this advert was made for its pairing and start of today. */
  answers?: SshAdvertAnswer;
  machineSignature: string;
}

export interface SshAdvertAnswer { machineId: string; pairingEpoch: number; observerBootId: string }

/**
 * One number for a pair. Each machine writes down its OWN time of pairing, so the two never are
 * equal; both together, in a fixed order, give both ends the same number, and it changes when
 * either of them pairs anew.
 */
export function sharedPairingEpoch(a: { machineId: string; pairingEpoch: number }, b: { machineId: string; pairingEpoch: number }): number {
  const ends = [a, b].sort((x, y) => x.machineId < y.machineId ? -1 : 1).map(end => [end.machineId, end.pairingEpoch]);
  return Number.parseInt(createHash('sha256').update(JSON.stringify(ends)).digest('hex').slice(0, 12), 16) + 1;
}

export function canonicalSshBootstrapAdvert(advert: Omit<SshBootstrapAdvert, 'machineSignature'>): string {
  return JSON.stringify({
    machineId: advert.machineId, agentId: advert.agentId, pairingEpoch: advert.pairingEpoch,
    observerBootId: advert.observerBootId, clientKeyGeneration: advert.clientKeyGeneration,
    hostKeyGeneration: advert.hostKeyGeneration, clientPublicKey: advert.clientPublicKey,
    sshHostPublicKeys: advert.sshHostPublicKeys, endpoints: advert.endpoints,
    ...(advert.standingSsh ? { standingSsh: advert.standingSsh } : {}),
    ...(advert.answers ? { answers: { machineId: advert.answers.machineId, pairingEpoch: advert.answers.pairingEpoch, observerBootId: advert.answers.observerBootId } } : {}),
    issuedAt: advert.issuedAt, expiresAt: advert.expiresAt,
    ...(advert.hostKeyTransitionSignature ? { hostKeyTransitionSignature: advert.hostKeyTransitionSignature } : {}),
  });
}

/** How far another machine's clock may be ahead of this one. */
export const CLOCK_AHEAD_MS = 30_000;

/** Structural security floor; MachineAuth signature/principal validation precedes this call. */
export function validateSshBootstrapAdvert(input: unknown, principalMachineId: string, principalAgentId: string, now = Date.now()): SshBootstrapAdvert {
  if (!input || typeof input !== 'object') throw new Error('invalid-ssh-advert');
  const row = input as SshBootstrapAdvert;
  if (row.machineId !== principalMachineId || row.agentId !== principalAgentId) throw new Error('ssh-advert-principal-mismatch');
  if (!Number.isSafeInteger(row.pairingEpoch) || row.pairingEpoch < 1 || !Number.isSafeInteger(row.clientKeyGeneration) || !Number.isSafeInteger(row.hostKeyGeneration)) throw new Error('ssh-advert-generation-invalid');
  const issuedAt = Date.parse(row.issuedAt);
  const expiresAt = Date.parse(row.expiresAt);
  // How long it may count is measured on the sender's clock alone: ours may be behind it, up to the 30 s allowed here.
  if (!Number.isFinite(issuedAt) || !Number.isFinite(expiresAt) || issuedAt > now + CLOCK_AHEAD_MS || expiresAt <= now || expiresAt <= issuedAt || expiresAt - issuedAt > 300_000) throw new Error('ssh-advert-expired');
  if (!Array.isArray(row.sshHostPublicKeys) || !validEd25519Key(row.clientPublicKey) || row.sshHostPublicKeys.length < 1 || row.sshHostPublicKeys.length > 2 || row.sshHostPublicKeys.some(key => !validEd25519Key(key))) throw new Error('ssh-advert-key-invalid');
  if (!Array.isArray(row.endpoints) || row.endpoints.length > 8 || row.endpoints.some(endpoint => !validEndpoint(endpoint))) throw new Error('ssh-advert-endpoint-invalid');
  if (row.standingSsh !== undefined && (!validStandingEndpoint(row.standingSsh) || !validEd25519Key(row.standingSsh.hostPublicKey))) throw new Error('ssh-advert-standing-endpoint-invalid');
  if (typeof row.observerBootId !== 'string' || row.observerBootId.length < 8 || row.observerBootId.length > 128 || typeof row.machineSignature !== 'string' || row.machineSignature.length < 32 || row.machineSignature.length > 512) throw new Error('ssh-advert-signature-invalid');
  if (row.hostKeyTransitionSignature !== undefined && (typeof row.hostKeyTransitionSignature !== 'string' || row.hostKeyTransitionSignature.length < 32 || row.hostKeyTransitionSignature.length > 512)) throw new Error('ssh-advert-transition-signature-invalid');
  if (row.answers !== undefined && (!row.answers || typeof row.answers.machineId !== 'string' || !Number.isSafeInteger(row.answers.pairingEpoch) || typeof row.answers.observerBootId !== 'string')) throw new Error('ssh-advert-answer-invalid');
  return row;
}

function validEd25519Key(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const parsed = utils.parseKey(value);
  return !(parsed instanceof Error) && parsed.type === 'ssh-ed25519';
}

function validStandingEndpoint(endpoint: SshBootstrapAdvert['standingSsh']): boolean {
  if (!endpoint || !Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535) return false;
  if (!/^[a-z_][a-z0-9_-]{0,31}$/i.test(endpoint.username)) return false;
  if (net.isIP(endpoint.host) !== 4) return false;
  const [a, b] = endpoint.host.split('.').map(Number);
  return a === 10 || (a === 100 && b >= 64 && b <= 127) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function validEndpoint(endpoint: SshBootstrapAdvert['endpoints'][number]): boolean {
  if (!['tailscale', 'lan', 'configured'].includes(endpoint.source) || !Number.isInteger(endpoint.port) || endpoint.port < 1024 || endpoint.port > 65535) return false;
  if (net.isIP(endpoint.host) !== 4) return false;
  const [a, b] = endpoint.host.split('.').map(Number);
  return a === 10 || (a === 100 && b >= 64 && b <= 127) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
