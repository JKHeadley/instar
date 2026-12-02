/** Immutable single-host policy, separate from message custody. No unseal path. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SingleInstanceLock } from './SingleInstanceLock.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { FencedLease } from './FencedLease.js';
import type { LeaseRecord } from './types.js';

export const CODEX_SINGLE_HOST_SEAL = 'state/codex-single-host-custody.json';
export const CODEX_SINGLE_HOST_PIN = 'state/codex-single-host-custody-pin.json';
export const CODEX_SINGLE_HOST_TOPOLOGY_LOCK = 'local/codex-single-host-topology.lock';
export const CODEX_SINGLE_HOST_GRAPH_RESERVATION = 'local/conversation-graph-single-host-exclusion.json';
export const CODEX_SINGLE_HOST_AUTHORITY_PATHS = [CODEX_SINGLE_HOST_SEAL, CODEX_SINGLE_HOST_PIN, CODEX_SINGLE_HOST_TOPOLOGY_LOCK, CODEX_SINGLE_HOST_GRAPH_RESERVATION] as const;
export interface CodexSingleHostSnapshot { machineId: string; generation: string }
interface Seal extends CodexSingleHostSnapshot {
  v: 1; mode: 'sealed-single-host'; signingPublicKeyHash: string; encryptionPublicKeyHash: string;
  keyEpoch: number; recoveryEpoch: number; establishedAt: string;
}
interface Pin extends CodexSingleHostSnapshot { v: 1; sealHash: string; requestId: string }
declare const tokenBrand: unique symbol;
export interface CodexSingleHostTopologyToken { readonly [tokenBrand]: true }
export type CodexSingleHostMutation = 'peer-identity' | 'local-identity' | 'pairing' | 'pool' | 'graph' | 'registry' | 'config' | 'lease';
export interface CodexSingleHostAuthorityInput {
  stateDir: string; config: unknown; instanceLock: SingleInstanceLock;
  /** Real existing PIS read-only inventory; invoked under topology exclusion. */
  priorCustodyInventory?: () => { stateDir: string; scopedInputs: number; handoffIntents: number } | null;
}
interface LockState { root: string; active: boolean; dev: number; ino: number; children: number }
const tokens = new WeakMap<object, LockState>();
const hash = (value: string | Buffer) => crypto.createHash('sha256').update(value).digest('hex');
export class CodexSingleHostCustodyError extends Error {
  constructor() { super('codex-single-host-authority-unavailable'); this.name = 'CodexSingleHostCustodyError'; }
}
const fail = (): never => { throw new CodexSingleHostCustodyError(); };
function object(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function exact(value: Record<string, unknown>, fields: string[]): boolean { return Object.keys(value).sort().join(',') === fields.sort().join(','); }
function integer(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (object(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value) ?? 'null';
}
function rootOf(value: string): string {
  if (!path.isAbsolute(value) || path.resolve(value) !== value || fs.realpathSync(value) !== value) return fail();
  const stat = fs.lstatSync(value);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.mode & 0o022) return fail();
  return value;
}
/** Existing generic writers may receive a path alias. Judge its real authority
 * root, so an alias neither bypasses a seal nor breaks ordinary unsealed use. */
function writerRootOf(value: string): string { return rootOf(fs.realpathSync(path.resolve(value))); }
function checkedPath(root: string, relative: string): string {
  const target = path.join(root, relative);
  if (!target.startsWith(root + path.sep)) return fail();
  let cursor = root;
  for (const component of path.relative(root, target).split(path.sep)) {
    cursor = path.join(cursor, component);
    let stat: fs.Stats;
    try { stat = fs.lstatSync(cursor); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') break; throw error; }
    if (stat.isSymbolicLink() || stat.mode & 0o022) return fail();
    if (cursor !== target && !stat.isDirectory()) return fail();
  }
  return target;
}
function read(root: string, relative: string, cap = 1024 * 1024): unknown | null {
  const file = checkedPath(root, relative);
  let before: fs.Stats;
  try { before = fs.lstatSync(file); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  if (!before.isFile() || before.nlink !== 1 || before.size > cap) return fail();
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd);
    if (opened.dev !== before.dev || opened.ino !== before.ino || !opened.isFile() || opened.size > cap || opened.nlink !== 1) return fail();
    const bytes = Buffer.alloc(cap + 1); let length = 0;
    while (length < bytes.length) { const n = fs.readSync(fd, bytes, length, bytes.length - length, null); if (!n) break; length += n; }
    const after = fs.fstatSync(fd), named = fs.lstatSync(file);
    if (length > cap || length !== opened.size || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs
      || after.ctimeMs !== opened.ctimeMs || named.dev !== opened.dev || named.ino !== opened.ino || named.nlink !== 1) return fail();
    return JSON.parse(bytes.subarray(0, length).toString('utf8'));
  } finally { fs.closeSync(fd); }
}
function present(root: string, relative: string): boolean {
  try { fs.lstatSync(checkedPath(root, relative)); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
}
function directory(root: string, relative: string): string[] {
  const target = checkedPath(root, relative);
  try { const stat = fs.lstatSync(target); if (!stat.isDirectory()) return fail(); return fs.readdirSync(target); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
}
function syncDirectory(target: string): void {
  const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function makeDirectory(root: string, relative: string): void {
  let cursor = root;
  for (const component of relative.split('/')) {
    const next = path.join(cursor, component);
    try { fs.mkdirSync(next, { mode: 0o700 }); syncDirectory(next); syncDirectory(cursor); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    checkedPath(root, path.relative(root, next));
    if (!fs.lstatSync(next).isDirectory()) return fail();
    cursor = next;
  }
}
function publish(root: string, relative: string, value: unknown): void {
  const file = checkedPath(root, relative), bytes = JSON.stringify(value) + '\n';
  const fd = fs.openSync(file, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  syncDirectory(path.dirname(file));
  if (JSON.stringify(read(root, relative)) !== JSON.stringify(value)) return fail();
}
function publicKeyHash(value: unknown, type: 'ed25519' | 'x25519'): string {
  if (typeof value !== 'string') return fail();
  const key = crypto.createPublicKey(value.includes('BEGIN PUBLIC KEY') ? value : { key: Buffer.from(value, 'base64'), format: 'der', type: 'spki' });
  if (key.asymmetricKeyType !== type) return fail();
  return hash(key.export({ format: 'der', type: 'spki' }));
}
/** Full prospective config, not a request's partial patch. */
export function codexSingleHostConfigAllowed(config: unknown): boolean {
  if (!object(config) || !object(config.memoryPrivacy) || !object(config.memoryPrivacy.codexSingleHostCustody)
    || !exact(config.memoryPrivacy.codexSingleHostCustody, ['provision','requestId'])
    || config.memoryPrivacy.codexSingleHostCustody.provision !== true
    || typeof config.memoryPrivacy.codexSingleHostCustody.requestId !== 'string'
    || !/^[A-Za-z0-9_-]{16,128}$/.test(config.memoryPrivacy.codexSingleHostCustody.requestId)
    || !object(config.multiMachine) || !object(config.updates) || config.updates.autoApply !== false) return false;
  const m = config.multiMachine;
  if (m.enabled !== false || m.autoFailover !== false || m.exactlyOnceIngress === true) return false;
  if (m.coherenceJournal !== undefined && (!object(m.coherenceJournal)
    || m.coherenceJournal.replication !== undefined && (!object(m.coherenceJournal.replication)
      || m.coherenceJournal.replication.enabled !== false))) return false;
  if (m.secretSync !== undefined && (!object(m.secretSync) || m.secretSync.enabled !== false || m.secretSync.pushEnabled === true)) return false;
  for (const name of ['sessionPool', 'serverDownRecovery', 'peerExecution', 'mutualSsh', 'identityReannounce', 'meshTransport', 'jobDefinitionSync']) {
    const item = m[name]; if (item !== undefined && (!object(item) || item.enabled !== false)) return false;
  }
  // This correction does not install or transition an existing graph.
  if (m.conversationGraph !== undefined) {
    if (!object(m.conversationGraph)) return false;
    for (const [key, value] of Object.entries(m.conversationGraph)) {
      if (['readEnabled', 'correctionsEnabled', 'cosTreeImport'].includes(key) && value === false) continue;
      if (key === 'storage' && object(value) && value.enabled === false && exact(value, ['enabled'])) continue;
      return false;
    }
  }
  return true;
}
function metadata(root: string): Omit<Seal, 'v' | 'mode' | 'generation' | 'establishedAt'> {
  const identity = read(root, 'machine/identity.json'), registry = read(root, 'machines/registry.json');
  if (!object(identity) || typeof identity.machineId !== 'string' || !/^m_[a-f0-9]{32}$/.test(identity.machineId)
    || !integer(identity.keyEpoch) || !integer(identity.recoveryEpoch)
    || !object(registry) || registry.version !== 1 || !object(registry.machines)
    || Object.keys(registry.machines).length !== 1) return fail();
  const row = registry.machines[identity.machineId];
  if (!object(row) || row.status !== 'active' || row.role !== 'awake' || row.revokedAt !== undefined) return fail();
  const validLocalLease = (lease: unknown): boolean => {
    if (!object(lease) || !exact(lease, ['holder','epoch','acquiredAt','expiresAt','nonce','signature',...(lease.released === undefined ? [] : ['released'])])
      || lease.holder !== identity.machineId || !integer(lease.epoch) || !integer(lease.nonce)
      || lease.released !== undefined && lease.released !== false
      || typeof lease.acquiredAt !== 'string' || typeof lease.expiresAt !== 'string'
      || !Number.isFinite(Date.parse(lease.acquiredAt)) || !Number.isFinite(Date.parse(lease.expiresAt))
      || Date.parse(lease.expiresAt) <= Date.parse(lease.acquiredAt) || typeof lease.signature !== 'string') return false;
    const key = crypto.createPublicKey({ key: Buffer.from(String(identity.signingPublicKey), 'base64'), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(FencedLease.canonicalize(lease as unknown as LeaseRecord)), key, Buffer.from(lease.signature, 'base64'));
  };
  if (registry.lease !== undefined && !validLocalLease(registry.lease)) return fail();
  // LocalLeaseStore is the production no-git lease authority. Do not invoke its
  // permissive constructor/load fallback or ignore an interrupted window lease.
  const localLease = read(root, 'lease-local.json');
  if (localLease !== null && (!object(localLease) || !exact(localLease, ['lease'])
    || localLease.lease !== null && !validLocalLease(localLease.lease))) return fail();
  if (directory(root, 'machines').some(name => name !== 'registry.json')) return fail();
  const epochs = read(root, 'state/identity-epochs.json');
  if (!object(epochs) || epochs.version !== 1 || !object(epochs.machines)
    || Object.keys(epochs.machines).length !== 1) return fail();
  const epoch = epochs.machines[identity.machineId];
  if (!object(epoch) || epoch.keyEpoch !== identity.keyEpoch || epoch.recoveryEpoch !== identity.recoveryEpoch
    || epoch.revokedAt !== undefined) return fail();
  const signingPublicKeyHash = publicKeyHash(identity.signingPublicKey, 'ed25519');
  if (!Array.isArray(epoch.signingKeys) || !epoch.signingKeys.some(entry => object(entry)
    && entry.epoch === identity.keyEpoch && typeof entry.publicKey === 'string'
    && entry.fingerprint === hash(entry.publicKey).slice(0, 32)
    && entry.validUntil === null && entry.revokedAt === null
    && publicKeyHash(entry.publicKey, 'ed25519') === signingPublicKeyHash)) return fail();
  const unacked = read(root, 'state/identity-unacked-rotations.json');
  if (unacked !== null && (!object(unacked) || unacked.version !== 1 || !object(unacked.rotations)
    || Object.keys(unacked.rotations).length !== 0)) return fail();
  for (const name of ['state/identity-transaction.json', 'state/identity-recovery-establishment.json',
    'state/machine-identity-activation-proof.json', 'machine/pairing-session.json']) if (present(root, name)) return fail();
  // Known graph authority lives in these roots, independently of live config.
  if (present(root, 'conversation-graph') || directory(root, 'state').some(name => name.startsWith('conversation-graph'))
    || directory(root, 'local').some(name => name.startsWith('conversation-graph'))) return fail();
  for (const name of directory(root, 'ownership/local')) {
    if (!name.endsWith('.json')) return fail();
    const owned = read(root, `ownership/local/${name}`);
    if (!object(owned) || owned.ownerMachineId !== identity.machineId || owned.status !== 'active'
      || owned.transferTo !== undefined || owned.takeover === true) return fail();
  }
  return { machineId: identity.machineId, signingPublicKeyHash,
    encryptionPublicKeyHash: publicKeyHash(identity.encryptionPublicKey, 'x25519'),
    keyEpoch: identity.keyEpoch, recoveryEpoch: identity.recoveryEpoch };
}
function sealState(root: string): { seal: Seal; pin: Pin } | null {
  const seal = read(root, CODEX_SINGLE_HOST_SEAL), pin = read(root, CODEX_SINGLE_HOST_PIN);
  if (seal === null && pin === null) return null;
  if (!object(seal) || !object(pin) || !exact(seal, ['v','mode','generation','machineId','signingPublicKeyHash','encryptionPublicKeyHash','keyEpoch','recoveryEpoch','establishedAt'])
    || !exact(pin, ['v','generation','machineId','sealHash','requestId']) || seal.v !== 1 || pin.v !== 1
    || seal.mode !== 'sealed-single-host' || typeof seal.generation !== 'string' || !/^[a-f0-9]{64}$/.test(seal.generation)
    || pin.generation !== seal.generation || pin.machineId !== seal.machineId || pin.sealHash !== hash(JSON.stringify(seal))
    || typeof pin.requestId !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(pin.requestId)
    || typeof seal.machineId !== 'string' || !/^m_[a-f0-9]{32}$/.test(seal.machineId)
    || !integer(seal.keyEpoch) || !integer(seal.recoveryEpoch)
    || typeof seal.signingPublicKeyHash !== 'string' || !/^[a-f0-9]{64}$/.test(seal.signingPublicKeyHash)
    || typeof seal.encryptionPublicKeyHash !== 'string' || !/^[a-f0-9]{64}$/.test(seal.encryptionPublicKeyHash)
    || typeof seal.establishedAt !== 'string' || !Number.isFinite(Date.parse(seal.establishedAt))) return fail();
  return { seal: seal as unknown as Seal, pin: pin as unknown as Pin };
}
function lockToken(root: string, token: CodexSingleHostTopologyToken): LockState {
  const state = tokens.get(token);
  if (!state?.active || state.root !== root) return fail();
  const stat = fs.lstatSync(checkedPath(root, CODEX_SINGLE_HOST_TOPOLOGY_LOCK));
  if (!stat.isDirectory() || stat.dev !== state.dev || stat.ino !== state.ino) return fail();
  return state;
}
function acquire(root: string): CodexSingleHostTopologyToken {
  makeDirectory(root, 'local');
  const dir = checkedPath(root, CODEX_SINGLE_HOST_TOPOLOGY_LOCK);
  try { fs.mkdirSync(dir, { mode: 0o700 }); } catch { return fail(); } // Never reclaim an uncertain lock.
  syncDirectory(dir); syncDirectory(path.dirname(dir));
  const stat = fs.lstatSync(dir), token = Object.freeze({}) as CodexSingleHostTopologyToken;
  tokens.set(token, { root, active: true, dev: stat.dev, ino: stat.ino, children: 0 }); return token;
}
function release(root: string, token: CodexSingleHostTopologyToken): void {
  const state = lockToken(root, token); state.active = false;
  // A detached nested continuation still owns possible writes. Never release
  // its physical exclusion merely because the outer callback returned.
  if (state.children !== 0) return fail();
  SafeFsExecutor.safeRmdirSync(path.join(root, CODEX_SINGLE_HOST_TOPOLOGY_LOCK), { operation: 'codex-single-host:release-topology-exclusion' });
  syncDirectory(path.join(root, 'local'));
}
/** An authority writer with an uncertain partial commit must not permit seal
 * establishment. Physical exclusion remains for explicit operator recovery. */
export function retainCodexSingleHostTopologyExclusion(stateDir:string,token:CodexSingleHostTopologyToken):never {
  const state=lockToken(writerRootOf(stateDir),token);state.active=false;return fail();
}
/** Writer callers must pass their exact prospective whole registry/config. */
export function assertCodexSingleHostMutationAllowed(stateDir: string, operation: CodexSingleHostMutation,
  prospective: unknown, token: CodexSingleHostTopologyToken): void {
  const root = writerRootOf(stateDir); lockToken(root, token);
  const state = sealState(root); if (!state) return;
  if (operation === 'config' && codexSingleHostConfigAllowed(prospective)
    && (prospective as {memoryPrivacy:{codexSingleHostCustody:{requestId:string}}}).memoryPrivacy.codexSingleHostCustody.requestId === state.pin.requestId) return;
  if (operation === 'registry' && object(prospective) && prospective.version === 1 && object(prospective.machines)
    && Object.keys(prospective.machines).length === 1) {
    const row = prospective.machines[state.seal.machineId];
    if (object(row) && row.status === 'active' && row.role === 'awake' && row.revokedAt === undefined
      && (prospective.lease === undefined || object(prospective.lease) && prospective.lease.holder === state.seal.machineId
        && prospective.lease.released !== true)) {
      const current = read(root, 'machines/registry.json');
      const projection = (value: unknown): string => {
        if (!object(value) || !object(value.machines) || !object(value.machines[state.seal.machineId])) return fail();
        const rows = value.machines, candidate = rows[state.seal.machineId];
        if (!object(candidate)) return fail();
        const local = { ...candidate };
        for (const key of ['name','nickname','nicknameSource','hardware','lastSeen']) delete local[key];
        return canonical({ ...value, machines: { ...rows, [state.seal.machineId]: local } });
      };
      if (projection(current) === projection(prospective)) return;
    }
  }
  return fail();
}
export function withCodexSingleHostTopologyMutation<T>(stateDir: string, operation: CodexSingleHostMutation,
  prospective: unknown, callback: (token: CodexSingleHostTopologyToken) => T,
  nested?: CodexSingleHostTopologyToken): T {
  const root = writerRootOf(stateDir), token = nested ?? acquire(root); let retain = false;
  try {
    lockToken(root, token); assertCodexSingleHostMutationAllowed(root, operation, prospective, token);
    const result = callback(token);
    if (result && typeof (result as { then?: unknown }).then === 'function') {
      // A misused synchronous callback may still be running. Do not release its
      // physical exclusion or leave a reusable in-process token behind.
      retain = true; tokens.get(token)!.active = false;
      void Promise.resolve(result).catch(() => undefined);
      return fail();
    }
    return result;
  } finally { if (!nested && !retain) release(root, token); }
}
export async function withCodexSingleHostTopologyMutationAsync<T>(stateDir: string, operation: CodexSingleHostMutation,
  prospective: unknown, callback: (token: CodexSingleHostTopologyToken) => Promise<T>,
  nested?: CodexSingleHostTopologyToken): Promise<T> {
  const root = writerRootOf(stateDir), token = nested ?? acquire(root);
  const state = lockToken(root, token);
  if (nested) state.children++;
  try { assertCodexSingleHostMutationAllowed(root, operation, prospective, token); return await callback(token); }
  finally { if (nested) state.children--; else release(root, token); }
}
/** Effectful graph activation reserves against a concurrent first seal before
 * asynchronous work. Ordinary inert construction must never call this. */
export function reserveCodexSingleHostGraphActivation(stateDir: string): void {
  withCodexSingleHostTopologyMutation(stateDir, 'graph', null, () => {
    const root = writerRootOf(stateDir), expected = { v: 1, graphActivationReserved: true };
    const existing = read(root, CODEX_SINGLE_HOST_GRAPH_RESERVATION);
    if (existing !== null) { if (canonical(existing) !== canonical(expected)) return fail(); return; }
    makeDirectory(root, 'local'); publish(root, CODEX_SINGLE_HOST_GRAPH_RESERVATION, expected);
  });
}
function heldInstance(input: CodexSingleHostAuthorityInput, root: string): void {
  if (!(input.instanceLock instanceof SingleInstanceLock) || input.instanceLock.lockPath() !== path.join(root, 'local/server-instance.lock')
    || !input.instanceLock.revalidate()) return fail();
}
function currentConfig(root:string,effective:unknown):void{
  // loadConfig's canonical authority is <project>/.instar/config.json. Read
  // only that exact root-local file; no giant config loader or cached snapshot.
  const disk=read(root,'config.json');
  if(!codexSingleHostConfigAllowed(effective)||!codexSingleHostConfigAllowed(disk))return fail();
  const request=(value:unknown)=>(value as {memoryPrivacy:{codexSingleHostCustody:{requestId:string}}}).memoryPrivacy.codexSingleHostCustody.requestId;
  if(request(disk)!==request(effective))return fail();
}
export function readCodexSingleHostCustodySnapshot(input: CodexSingleHostAuthorityInput): CodexSingleHostSnapshot | null {
  try {
    const root = rootOf(input.stateDir); heldInstance(input, root);
    currentConfig(root,input.config);
    if (present(root, CODEX_SINGLE_HOST_TOPOLOGY_LOCK)) return null;
    const state = sealState(root); if (!state) return null;
    if ((input.config as {memoryPrivacy:{codexSingleHostCustody:{requestId:string}}}).memoryPrivacy.codexSingleHostCustody.requestId !== state.pin.requestId) return null;
    const current = metadata(root);
    if (Object.entries(current).some(([key,value]) => state.seal[key as keyof Seal] !== value)
      || present(root, CODEX_SINGLE_HOST_TOPOLOGY_LOCK)) return null;
    heldInstance(input, root);
    currentConfig(root,input.config);
    return { machineId: state.seal.machineId, generation: state.seal.generation };
  } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */ console.warn('[memory-privacy] Could not verify the single-host custody seal'); return null; }
}
/** A failed sealed read is NEVER permission to fall back to remote startup. */
export function readCodexSingleHostBootDisposition(input:CodexSingleHostAuthorityInput):'untouched'|'sealed'|'refused'{
  try{
    const root=rootOf(input.stateDir);heldInstance(input,root);
    if(present(root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK))return 'refused';
    const seal=present(root,CODEX_SINGLE_HOST_SEAL),pin=present(root,CODEX_SINGLE_HOST_PIN);
    if(seal||pin)return readCodexSingleHostCustodySnapshot(input)?'sealed':'refused';
    const disk=read(root,'config.json');
    const hasRequest=(config:unknown):boolean=>{
      if(!object(config))return fail();
      if(config.memoryPrivacy===undefined)return false;
      if(!object(config.memoryPrivacy))return fail();
      return Object.prototype.hasOwnProperty.call(config.memoryPrivacy,'codexSingleHostCustody');
    };
    if(hasRequest(input.config)||hasRequest(disk))return 'refused';
    // Recheck all negative facts after the configuration read. Missing or
    // uncertain metadata is not collapsed into an ordinary unsealed result.
    if(present(root,CODEX_SINGLE_HOST_SEAL)||present(root,CODEX_SINGLE_HOST_PIN)
      ||present(root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK))return 'refused';
    heldInstance(input,root);return 'untouched';
  }catch{return 'refused';}
}
/** One-shot provisioning entry. Existing or interrupted authority is never recreated. */
export function sealCodexSingleHostCustody(input: CodexSingleHostAuthorityInput,
  nested?: CodexSingleHostTopologyToken): CodexSingleHostSnapshot {
  const root = rootOf(input.stateDir); heldInstance(input, root);
  currentConfig(root,input.config);
  const token = nested ?? acquire(root);
  try {
    lockToken(root, token);
    currentConfig(root,input.config);
    heldInstance(input, root);
    if (sealState(root) !== null) return fail();
    const current = metadata(root);
    // Delegate any existing SQLite/WAL history to its canonical read-only
    // authority. An ordinary legacy queue is not evidence of scoped debt.
    const queueFiles = directory(root, 'state').some(name => /^pending-inbound(?:-shadow)?\..*\.sqlite(?:-wal|-shm)?$/.test(name));
    if (input.priorCustodyInventory || queueFiles) {
      const custody = input.priorCustodyInventory?.();
      if (!custody || custody.stateDir !== root || !integer(custody.scopedInputs) || !integer(custody.handoffIntents)
        || custody.scopedInputs !== 0 || custody.handoffIntents !== 0) return fail();
    }
    for (const name of directory(root, 'state/sessions')) {
      if (!name.endsWith('.json')) return fail();
      const session = read(root, `state/sessions/${name}`);
      if (!object(session) || session.memoryRuntime !== undefined || session.memoryScopeDir !== undefined
        || session.memoryAudience !== undefined) return fail();
    }
    const seal: Seal = { v: 1, mode: 'sealed-single-host', generation: crypto.randomBytes(32).toString('hex'),
      ...current, establishedAt: new Date().toISOString() };
    const pin: Pin = { v: 1, generation: seal.generation, machineId: seal.machineId, sealHash: hash(JSON.stringify(seal)),
      requestId: (input.config as {memoryPrivacy:{codexSingleHostCustody:{requestId:string}}}).memoryPrivacy.codexSingleHostCustody.requestId };
    makeDirectory(root, 'state');
    publish(root, CODEX_SINGLE_HOST_PIN, pin); // Durable expected generation exists BEFORE the latch.
    heldInstance(input, root);
    if (JSON.stringify(metadata(root)) !== JSON.stringify(current)) return fail();
    currentConfig(root,input.config);
    publish(root, CODEX_SINGLE_HOST_SEAL, seal);
    return { machineId: seal.machineId, generation: seal.generation };
  } finally { if (!nested) release(root, token); }
}
