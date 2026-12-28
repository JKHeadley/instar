import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MachineSshIdentity } from '../../src/core/MachineSshIdentity.js';
import { waitFor } from '../helpers/setup.js';
import { MutualSshRuntime, type MutualSshPeer } from '../../src/core/MutualSshRuntime.js';
import { MutualSshVerifier, SshKeyRefusedError, type SshProbeTarget } from '../../src/core/MutualSshVerifier.js';
import { PeerAuthorizedKeys } from '../../src/core/PeerAuthorizedKeys.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { canonicalSshBootstrapAdvert, sharedPairingEpoch, type SshBootstrapAdvert } from '../../src/core/SshBootstrapAdvert.js';

const roots: string[] = [];
const running: MutualSshRuntime[] = [];
const temp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-number-')); roots.push(dir); return dir; };
const pause = () => new Promise(resolve => setTimeout(resolve, 5));

/** Starts, then waits until the first round, which runs beside the start, is through. */
const begin = async (runtime: MutualSshRuntime): Promise<void> => {
  await runtime.start();
  await waitFor(() => !(runtime as unknown as { running: boolean }).running, 15_000, 5);
};

/** Two real machines of one agent: real keys, real SSH over loopback, and each with its OWN time of pairing. */
type Id = 'alpha' | 'beta';
const other = (id: Id): Id => (id === 'alpha' ? 'beta' : 'alpha');
class Pair {
  readonly keys = Object.fromEntries(['alpha', 'beta'].map(id => [id, generateKeyPairSync('ed25519')])) as Record<Id, { privateKey: KeyObject; publicKey: KeyObject }>;
  readonly state: Record<Id, string> = { alpha: temp(), beta: temp() };
  readonly home: Record<Id, string> = { alpha: temp(), beta: temp() };
  /** What each machine wrote down as the time it paired with the other one. */
  readonly pairedAt: Record<Id, number> = { alpha: 1_000_031, beta: 1_000_000 };
  readonly sent: Array<{ from: Id; type: string; body: unknown }> = [];
  readonly runtime = {} as Record<Id, MutualSshRuntime>;
  /** How far each machine's clock is ahead, and the machine whose code is running now. */
  readonly ahead: Record<Id, number> = { alpha: 0, beta: 0 };
  /** How much longer than this test each machine has been running, in milliseconds. */
  readonly runningFor: Record<Id, number> = { alpha: 0, beta: 0 };
  private here: Id = 'alpha';

  constructor() {
    const real = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => real() + this.ahead[this.here]);
    const sinceStart = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => sinceStart() + this.runningFor[this.here]);
  }

  at<T>(id: Id, run: () => T): T { const before = this.here; this.here = id; try { return run(); } finally { this.here = before; } }

  async start(id: Id, boot: string): Promise<void> {
    const peerId = other(id);
    const peers = (): MutualSshPeer[] => [{ machineId: peerId, pairingEpoch: this.pairedAt[id], machineFingerprint: `${peerId}-fp`, endpoints: [] }];
    const runtime = new MutualSshRuntime({
      stateDir: this.state[id], agentId: 'agent', selfMachineId: id, selfMachineFingerprint: `${id}-fp`, observerBootId: `${id}-${boot}`,
      bindHost: '127.0.0.1', bindPort: 0, dryRun: false, cadenceMs: 3_600_000, machineIds: ['alpha', 'beta'],
      peerExecution: { agentHome: this.home[id], dryRun: false, requiredForReadiness: false },
      listPeers: peers,
      sign: payload => sign(null, Buffer.from(payload), this.keys[id].privateKey).toString('base64'),
      verify: (machineId, payload, signature) => verify(null, Buffer.from(payload), this.keys[machineId as Id].publicKey, Buffer.from(signature, 'base64')),
      send: async (target, command) => {
        const receiver = this.runtime[target as Id];
        if (!receiver) throw new Error('not-started');
        const body = command.type === 'ssh-bootstrap-advert' ? command.advert : command.proof;
        this.sent.push({ from: id, type: command.type, body });
        if (command.type === 'ssh-proof-publish') return this.at(peerId, () => receiver.handleProof(command.proof, id));
        const answer = this.at(peerId, () => receiver.handleAdvert(command.advert, id));
        this.sent.push({ from: peerId, type: command.type, body: answer.advert });
        return answer;
      },
    });
    // The program never advertises loopback; the probe below goes there instead.
    const listening = runtime as unknown as { listen: { host: string; port: number } | null; ensureEndpoint(): Promise<void> };
    const ensure = listening.ensureEndpoint.bind(runtime);
    listening.ensureEndpoint = async () => { await ensure(); if (listening.listen) listening.listen = { host: '10.0.0.1', port: listening.listen.port }; };
    // Both machines live in this one process: a login at this one is judged by its own running time, not the caller's.
    (runtime as unknown as { admissionStore: { clock: { monotonicNow(): number } } }).admissionStore.clock.monotonicNow = () => this.at(id, () => performance.now());
    this.runtime[id] = runtime;
    running.push(runtime);
    this.here = id;
    await begin(runtime);
  }

  async rounds(ids: readonly Id[] = ['alpha', 'beta', 'alpha', 'beta']): Promise<void> { for (const id of ids) { this.here = id; await this.runtime[id].tick(); } }
  keyHeldBy(id: Id): string[] { return new PeerAuthorizedKeys(this.home[id], false).machines('agent'); }
  proven(id: Id): boolean { return this.at(id, () => this.runtime[id].status().pairs[0].mutual); }
  number(): number { return sharedPairingEpoch({ machineId: 'alpha', pairingEpoch: this.pairedAt.alpha }, { machineId: 'beta', pairingEpoch: this.pairedAt.beta }); }
  last(from: Id, type: string): unknown { return this.sent.filter(row => row.from === from && row.type === type).at(-1)!.body; }
  async up(): Promise<this> { await this.start('alpha', 'boot-1'); await this.start('beta', 'boot-1'); await this.rounds(); return this; }
}

describe('two machines whose pairing times differ', () => {
  let probesAnswer = true;
  let probed: SshProbeTarget;
  beforeEach(() => {
    probesAnswer = true;
    const probe = MutualSshVerifier.prototype.probe;
    vi.spyOn(MutualSshVerifier.prototype, 'probe').mockImplementation(function (this: MutualSshVerifier, target) {
      probed = target;
      return probesAnswer ? probe.call(this, { ...target, host: '127.0.0.1' }) : Promise.reject(new Error('no-fresh-proof'));
    });
  });
  afterEach(async () => {
    for (const runtime of running.splice(0)) await runtime.rollback();
    vi.restoreAllMocks();
    for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'mutual-ssh-pairing-number.test.ts:cleanup' });
  });

  it('prove each other in both directions and give each other a key', async () => {
    const pair = await new Pair().up();
    expect(pair.pairedAt.alpha).not.toBe(pair.pairedAt.beta);
    expect([pair.proven('alpha'), pair.proven('beta')]).toEqual([true, true]);
    expect([pair.keyHeldBy('alpha'), pair.keyHeldBy('beta')]).toEqual([['beta'], ['alpha']]);
    expect((pair.last('alpha', 'ssh-proof-publish') as { pairingEpoch: number }).pairingEpoch).toBe(pair.number());
  }, 30_000);

  it('prove each other also when one clock is two seconds ahead', async () => {
    const pair = new Pair();
    pair.ahead.beta = 2_000;
    await pair.up();
    expect([pair.proven('alpha'), pair.proven('beta')]).toEqual([true, true]);
    expect([pair.keyHeldBy('alpha'), pair.keyHeldBy('beta')]).toEqual([['beta'], ['alpha']]);
  }, 30_000);

  // The time since a start is each machine's own. Sent along, it made the evidence of a machine
  // that started later count as expired at the one that had been running longer, for ever.
  it.each([['alpha', 'beta'], ['beta', 'alpha']] as const)('prove each other when %s has been running a quarter of an hour longer than %s', async (longer) => {
    const pair = new Pair();
    pair.runningFor[longer] = 1_000_000;
    await pair.up();
    expect([pair.proven('alpha'), pair.proven('beta')]).toEqual([true, true]);
    const published = pair.sent.filter(row => row.type === 'ssh-proof-publish');
    expect(published.length).toBeGreaterThan(1);
    expect(published.filter(row => 'monotonicDeadlineMs' in (row.body as object))).toEqual([]);
  }, 30_000);

  it('evidence of an older machine that still sends its own running time is taken, and that number changes nothing', async () => {
    const pair = await new Pair().up();
    const proof = pair.last('beta', 'ssh-proof-publish') as object;
    const arrives = (monotonicDeadlineMs: number) => pair.at('alpha', () => pair.runtime.alpha.handleProof({ ...proof, monotonicDeadlineMs }, 'beta'));
    pair.runningFor.alpha = 1_000_000;
    expect(arrives(330_000)).toEqual({ accepted: true });
    expect(pair.at('alpha', () => pair.runtime.alpha.handleProof(proof, 'beta'))).toEqual({ accepted: true });
    // A very large number buys no time: five minutes later without new evidence the pair is not proven.
    expect(arrives(9e15)).toEqual({ accepted: true });
    pair.runningFor.alpha += 301_000;
    expect(pair.proven('alpha')).toBe(false);
    pair.ahead.alpha = 301_000;
    expect(() => arrives(9e15)).toThrow('ssh-proof-expired');
  }, 30_000);

  it.each([['the other machine pairs anew', 'beta', 2_000_000], ['this machine pairs anew, with a clock that is behind', 'alpha', 500]] as const)('%s: old evidence is refused, new evidence works', async (_name, who, time) => {
    const pair = await new Pair().up();
    const oldAdvert = pair.last('beta', 'ssh-bootstrap-advert') as SshBootstrapAdvert;
    const oldProof = pair.last('beta', 'ssh-proof-publish');
    const before = pair.number();
    pair.pairedAt[who] = time;
    if (who === 'alpha') {
      // Before any new round: the delayed advert signs back the old time and installs nothing.
      expect(pair.runtime.alpha.handleAdvert(oldAdvert, 'beta').bound).toBe(false);
      expect(() => pair.runtime.alpha.handleProof(oldProof, 'beta')).toThrow('ssh-proof-epoch-mismatch');
    }
    await pause();
    await pair.rounds();
    expect(pair.number()).not.toBe(before);
    expect([pair.proven('alpha'), pair.proven('beta')]).toEqual([true, true]);
    expect([pair.keyHeldBy('alpha'), pair.keyHeldBy('beta')]).toEqual([['beta'], ['alpha']]);
    if (who === 'beta') expect(() => pair.runtime.alpha.handleAdvert(oldAdvert, 'beta')).toThrow('ssh-advert-older-than-installed');
    else expect(pair.runtime.alpha.handleAdvert(oldAdvert, 'beta').bound).toBe(false);
    expect(() => pair.runtime.alpha.handleProof(oldProof, 'beta')).toThrow('ssh-proof-epoch-mismatch');
    expect(pair.proven('alpha')).toBe(true);
  }, 30_000);

  it('a delayed advert and proof count for nothing after a restart, until the other machine signs back the new start', async () => {
    const pair = await new Pair().up();
    const oldAdvert = pair.last('beta', 'ssh-bootstrap-advert') as SshBootstrapAdvert;
    const oldProof = pair.last('beta', 'ssh-proof-publish');
    await pair.runtime.alpha.rollback();
    const beta = pair.runtime.beta;
    delete (pair.runtime as Partial<Record<Id, MutualSshRuntime>>).beta;
    await pair.start('alpha', 'boot-2');
    expect(pair.runtime.alpha.handleAdvert(oldAdvert, 'beta').bound).toBe(false);
    expect(() => pair.runtime.alpha.handleProof(oldProof, 'beta')).toThrow('ssh-proof-epoch-mismatch');
    expect(pair.proven('alpha')).toBe(false);
    pair.runtime.beta = beta;
    await pair.rounds();
    expect([pair.proven('alpha'), pair.proven('beta')]).toEqual([true, true]);
  }, 30_000);

  it.each([['paired anew meanwhile', 2_000_000, []], ['still paired as before', 1_000_000, ['beta']]] as const)('after a restart without fresh proof, a key of a machine %s', async (_name, time, held) => {
    const pair = await new Pair().up();
    const file = new PeerAuthorizedKeys(pair.home.alpha, false).file;
    const before = fs.readFileSync(file, 'utf8');
    await pair.runtime.alpha.rollback();
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
    pair.pairedAt.beta = time;
    probesAnswer = false;
    await pause();
    await pair.start('alpha', 'boot-2');
    await pair.rounds(['beta', 'alpha']); // a third failed check in a row would pause this direction for 15 minutes
    expect(pair.proven('alpha')).toBe(false);
    expect(pair.keyHeldBy('alpha')).toEqual(held);
    if (held.length > 0) expect(fs.readFileSync(file, 'utf8')).toBe(before);
    probesAnswer = true;
    await pair.rounds();
    expect([pair.proven('alpha'), pair.proven('beta')]).toEqual([true, true]);
    expect(pair.keyHeldBy('alpha')).toEqual(['beta']);
  }, 30_000);

  it('after a restart, another key under the same number and generation does not keep the old login', async () => {
    const pair = await new Pair().up();
    await pair.runtime.alpha.rollback();
    const { file } = new PeerAuthorizedKeys(pair.home.alpha, false);
    const other = new MachineSshIdentity(temp(), 'agent', 'other').ensure().clientPublicKey.split(' ')[1];
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/ssh-ed25519 \S+/, `ssh-ed25519 ${other}`), { mode: 0o600 });
    expect(pair.keyHeldBy('alpha')).toEqual(['beta']);
    probesAnswer = false;
    await pair.start('alpha', 'boot-2');
    await pair.rounds();
    expect(pair.keyHeldBy('alpha')).toEqual([]);
  }, 30_000);

  it('a key the other end does not know is refused in the words the program waits for', async () => {
    await new Pair().up();
    const stranger = new MachineSshIdentity(temp(), 'agent', 'stranger').ensure().clientPrivateKeyPath;
    await expect(new MutualSshVerifier().probe({ ...probed, clientPrivateKeyPath: stranger })).rejects.toBeInstanceOf(SshKeyRefusedError);
  }, 30_000);

  it('a server that is down costs no key: the login to its machine stays usable', async () => {
    const pair = await new Pair().up();
    const alphaFile = new PeerAuthorizedKeys(pair.home.alpha, false).file;
    const before = fs.readFileSync(alphaFile, 'utf8');
    const ownKey = () => new MachineSshIdentity(pair.state.beta, 'agent', 'beta').ensure().clientPublicKey;
    const own = ownKey();
    await pair.runtime.alpha.rollback();
    delete (pair.runtime as Partial<Record<Id, MutualSshRuntime>>).alpha;
    await pair.runtime.beta.tick();
    expect(pair.runtime.beta.status().directions.some(direction => direction.attempts === 4)).toBe(true);
    expect(ownKey()).toBe(own);
    expect(fs.readFileSync(alphaFile, 'utf8')).toBe(before);
  }, 30_000);

  it('paired anew on this side while the other machine is away: the old key goes at once', async () => {
    const pair = await new Pair().up();
    delete (pair.runtime as Partial<Record<Id, MutualSshRuntime>>).beta;
    pair.pairedAt.alpha = 3_000_000;
    await pair.runtime.alpha.tick();
    expect(pair.keyHeldBy('alpha')).toEqual([]);
    expect(pair.proven('alpha')).toBe(false);
  }, 30_000);

  it('an advert of the old pairing, signed in the same instant as the new one, changes nothing', async () => {
    const pair = await new Pair().up();
    pair.pairedAt.beta = 2_000_000;
    await pause();
    await pair.rounds();
    const { machineSignature: _, ...current } = pair.last('beta', 'ssh-bootstrap-advert') as SshBootstrapAdvert;
    const signed = (advert: Omit<SshBootstrapAdvert, 'machineSignature'>) => ({ ...advert, machineSignature: sign(null, Buffer.from(canonicalSshBootstrapAdvert(advert)), pair.keys.beta.privateKey).toString('base64') });
    expect(() => pair.runtime.alpha.handleAdvert(signed({ ...current, pairingEpoch: 1_000_000 }), 'beta')).toThrow('ssh-advert-older-than-installed');
    expect(pair.runtime.alpha.handleAdvert(signed(current), 'beta').bound).toBe(true);
    expect(pair.proven('alpha')).toBe(true);
    expect(pair.keyHeldBy('alpha')).toEqual(['beta']);
  }, 30_000);

  it('names a machine that has the feature switched off, instead of dropping its answer', async () => {
    const stateDir = temp();
    const runtime = new MutualSshRuntime({
      stateDir, agentId: 'agent', selfMachineId: 'alpha', selfMachineFingerprint: 'alpha-fp', observerBootId: 'alpha-boot', bindHost: '127.0.0.1', bindPort: 0,
      dryRun: true, machineIds: ['alpha', 'beta'], listPeers: () => [{ machineId: 'beta', pairingEpoch: 1, machineFingerprint: 'beta-fp', endpoints: [] }],
      send: async () => ({ ok: false, reason: 'mutual-ssh-disabled' }), sign: () => 'x'.repeat(64), verify: () => true,
    });
    running.push(runtime);
    await begin(runtime);
    expect(runtime.status().bootstrapFailures).toEqual([expect.objectContaining({ machineId: 'beta', detail: 'mutual-ssh-disabled' })]);
  });
});
