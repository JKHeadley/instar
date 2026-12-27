/**
 * Tier 1 — SingleEntryProvision (docs/specs/single-entry-provision.md).
 *
 * The sender-only operation: one allowlisted entry to one enrolled machine per explicit request,
 * authorized only by the sending machine's own config setting (exact pairs). Real X25519 crypto and
 * the REAL, unchanged receiver (SecretShareHandler) close the round-trip. Both sides of every gate:
 * the setting, the request shape, the lead, the registry, the vault, the journal, the peer answer.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateEncryptionKeyPair } from '../../src/core/MachineIdentity.js';
import { SecretShareHandler, type SecretShareCommand } from '../../src/core/SecretSync.js';
import {
  SingleEntryProvision,
  ProvisionJournal,
  parseProvisionAllow,
  vaultMetadataRevision,
  SINGLE_ENTRY_PROVISION_ALLOW_FILE,
  PROVISION_JOURNAL_FILE,
  readProvisionAllowFile,
  PROVISION_ENTRY_ALLOWLIST,
  type SingleEntryProvisionDeps,
  type ProvisionRecord,
  type ProvisionTarget,
} from '../../src/core/SingleEntryProvision.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const VALUE = 'tok-UNIT-SECRET-5d1e9a';
const SELF = 'm_lead';
const TARGET = 'm_worker';

function peerKeys() {
  const kp = generateEncryptionKeyPair();
  return {
    pub: crypto.createPublicKey(kp.publicKey).export({ type: 'spki', format: 'der' }).toString('base64'),
    priv: crypto.createPrivateKey(kp.privateKey),
  };
}

describe('parseProvisionAllow — exact pairs only, fail closed', () => {
  it('accepts exact {entry, machineId} pairs', () => {
    expect(parseProvisionAllow([{ entry: 'authToken', machineId: TARGET }], SELF)).toEqual([{ entry: 'authToken', machineId: TARGET }]);
  });
  it.each([
    ['absent', undefined],
    ['not an array', { entry: 'authToken', machineId: TARGET }],
    ['wildcard machine', [{ entry: 'authToken', machineId: '*' }]],
    ['wildcard entry', [{ entry: '*', machineId: TARGET }]],
    ['unknown entry', [{ entry: 'telegram.token', machineId: TARGET }]],
    ['container entry', [{ entry: 'secretDrops', machineId: TARGET }]],
    ['extra field', [{ entry: 'authToken', machineId: TARGET, sender: SELF }]],
    ['list of machines', [{ entry: 'authToken', machineId: [TARGET] }]],
    ['self', [{ entry: 'authToken', machineId: SELF }]],
    ['duplicate pair', [{ entry: 'authToken', machineId: TARGET }, { entry: 'authToken', machineId: TARGET }]],
  ])('refuses %s (yields no pairs at all)', (_label, raw) => {
    expect(parseProvisionAllow(raw, SELF)).toEqual([]);
  });
  it('the allowlist holds only authToken', () => {
    expect([...PROVISION_ENTRY_ALLOWLIST]).toEqual(['authToken']);
    expect(SINGLE_ENTRY_PROVISION_ALLOW_FILE).toBe(path.join('machine', 'single-entry-provision-allow.json'));
    expect(PROVISION_JOURNAL_FILE).toBe(path.join('state', 'machine-local', 'single-entry-provision-journal.json'));
  });
});

describe('SingleEntryProvision — the sender', () => {
  let dir: string;
  let peer: ReturnType<typeof peerKeys>;
  let peerVault: Record<string, unknown>;
  let sends: { target: ProvisionTarget; command: SecretShareCommand }[];
  let allow: unknown;
  let lead: { holder: boolean; generation: string } | null;
  let targetKey: string;
  let revision: string | null;
  let vault: Record<string, unknown>;
  let sendImpl: (t: ProvisionTarget, c: SecretShareCommand) => Promise<{ status: number; ok: boolean; result?: unknown; reason?: string }>;

  const handler = () => new SecretShareHandler({ ownEncryptionPrivateKey: () => peer.priv, store: { set: (k, v) => { peerVault[k] = v; } } });

  function build(over: Partial<SingleEntryProvisionDeps> = {}): SingleEntryProvision {
    return new SingleEntryProvision({
      agentId: 'agent-x',
      allowSetting: () => allow,
      selfMachineId: () => SELF,
      lead: () => lead,
      resolveTarget: (id) => id === TARGET
        ? { ok: true, target: { machineId: TARGET, url: 'https://worker.example', signingPublicKeyPem: targetKey, encryptionPublicKeyB64: peer.pub } }
        : { ok: false, reason: 'not-active-enrolled' },
      readEntry: (name) => vault[name],
      sourceRevision: () => revision,
      send: (t, c) => sendImpl(t, c),
      journal: new ProvisionJournal(dir),
      ...over,
    });
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sep-unit-'));
    peer = peerKeys();
    peerVault = { unrelated: 'keep-me' };
    sends = [];
    allow = [{ entry: 'authToken', machineId: TARGET }];
    lead = { holder: true, generation: '7' };
    targetKey = 'SIGNING-KEY-A';
    revision = 'rev-1';
    vault = { authToken: VALUE, other: 'not-sent', telegram: { token: 'not-sent-either' } };
    sendImpl = async (t, c) => { sends.push({ target: t, command: c }); return { status: 200, ok: true, result: handler().handle(JSON.parse(JSON.stringify(c)), SELF) }; };
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/single-entry-provision.test.ts' }); });

  it('delivers exactly one entry to exactly one machine through the unchanged receiver', async () => {
    const out = await build().provision({ requestId: 'req-00000001', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(200);
    expect(out.record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
    expect(sends[0].target.machineId).toBe(TARGET);
    expect(peerVault).toEqual({ unrelated: 'keep-me', authToken: VALUE });
    expect(out.record?.binding).toMatchObject({ sourceMachineId: SELF, targetMachineId: TARGET, entry: 'authToken', leadGeneration: '7', sourceRevision: 'rev-1' });
  });

  it('never puts the value (or its sha256) in the outcome, the journal or the command envelope fields', async () => {
    const out = await build().provision({ requestId: 'req-00000002', targetMachineId: TARGET });
    const digest = crypto.createHash('sha256').update(VALUE).digest('hex');
    const journal = fs.readFileSync(path.join(dir, PROVISION_JOURNAL_FILE), 'utf8');
    for (const text of [JSON.stringify(out), journal]) {
      expect(text).not.toContain(VALUE);
      expect(text).not.toContain(digest.slice(0, 16));
    }
    expect(sends[0].command.encrypted).not.toContain(VALUE);
    expect((fs.statSync(path.join(dir, PROVISION_JOURNAL_FILE)).mode & 0o777)).toBe(0o600);
  });

  it('is off (503) without the setting, and off again the moment the setting is removed', async () => {
    allow = undefined;
    expect((await build().provision({ requestId: 'req-00000003', targetMachineId: TARGET })).httpStatus).toBe(503);
    allow = [];
    expect((await build().provision({ requestId: 'req-00000003', targetMachineId: TARGET })).httpStatus).toBe(503);
    expect(sends).toHaveLength(0);
  });

  it('refuses a machine that is not an allowed pair (403), with nothing sent', async () => {
    allow = [{ entry: 'authToken', machineId: 'm_other' }];
    const out = await build().provision({ requestId: 'req-00000004', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(403);
    expect(out.error).toBe('pair-not-allowed');
    expect(sends).toHaveLength(0);
  });

  it.each([
    ['an extra field (caller-supplied key)', { requestId: 'req-00000005', targetMachineId: TARGET, encryptionPublicKey: 'x' }],
    ['a caller-supplied address', { requestId: 'req-00000005', targetMachineId: TARGET, url: 'https://evil' }],
    ['a caller-supplied value', { requestId: 'req-00000005', targetMachineId: TARGET, value: 'x' }],
    ['a short request id', { requestId: 'abc', targetMachineId: TARGET }],
    ['a nickname target', { requestId: 'req-00000005', targetMachineId: 'Laptop' }],
    ['a non-allowlisted entry', { requestId: 'req-00000005', targetMachineId: TARGET, entry: 'telegram.token' }],
  ])('refuses %s (400), with nothing sent', async (_l, body) => {
    const out = await build().provision(body);
    expect(out.httpStatus).toBe(400);
    expect(sends).toHaveLength(0);
  });

  it('requires the lead lease (both sides)', async () => {
    lead = { holder: false, generation: '7' };
    expect((await build().provision({ requestId: 'req-00000006', targetMachineId: TARGET })).error).toBe('not-lead');
    lead = null;
    expect((await build().provision({ requestId: 'req-00000007', targetMachineId: TARGET })).error).toBe('lead-unknown');
    expect(sends).toHaveLength(0);
    lead = { holder: true, generation: '8' };
    expect((await build().provision({ requestId: 'req-00000008', targetMachineId: TARGET })).record?.state).toBe('acknowledged');
  });

  it('refuses a target the registry does not hold as active (never resolved from the request)', async () => {
    allow = [{ entry: 'authToken', machineId: 'm_retired' }];
    const out = await build().provision({ requestId: 'req-00000009', targetMachineId: 'm_retired' });
    expect(out.error).toBe('target-not-active-enrolled');
    expect(sends).toHaveLength(0);
  });

  it('refuses when the vault is unavailable or the entry is absent', async () => {
    revision = null;
    expect((await build().provision({ requestId: 'req-00000010', targetMachineId: TARGET })).error).toBe('vault-unavailable');
    revision = 'rev-1';
    vault = {};
    expect((await build().provision({ requestId: 'req-00000011', targetMachineId: TARGET })).error).toBe('entry-absent-or-not-scalar');
    const unreadable = await build({ readEntry: () => { throw new Error(`boom ${VALUE}`); } }).provision({ requestId: 'req-00000012', targetMachineId: TARGET });
    expect(unreadable.error).toBe('vault-unreadable');
    expect(JSON.stringify(unreadable)).not.toContain(VALUE);
    expect(sends).toHaveLength(0);
  });

  it('a change between bind and dispatch (key rotated, lead lost) makes the attempt stale and sends nothing', async () => {
    let reads = 0;
    const sep = build({ sourceRevision: () => (++reads > 1 ? 'rev-2' : 'rev-1') });
    expect((await sep.provision({ requestId: 'req-00000013', targetMachineId: TARGET })).error).toBe('stale:binding-changed');
    let calls = 0;
    const rotating = build({
      resolveTarget: () => ({ ok: true, target: { machineId: TARGET, url: 'https://worker.example', signingPublicKeyPem: ++calls > 1 ? 'SIGNING-KEY-B' : 'SIGNING-KEY-A', encryptionPublicKeyB64: peer.pub } }),
    });
    expect((await rotating.provision({ requestId: 'req-00000014', targetMachineId: TARGET })).error).toBe('stale:binding-changed');
    let leadCalls = 0;
    const losing = build({ lead: () => (++leadCalls > 1 ? { holder: false, generation: '7' } : { holder: true, generation: '7' }) });
    expect((await losing.provision({ requestId: 'req-00000015', targetMachineId: TARGET })).error).toBe('stale:not-lead');
    expect(sends).toHaveLength(0);
  });

  it('a repeated request id returns the recorded state and never sends twice; a changed request under it is refused', async () => {
    const sep = build();
    await sep.provision({ requestId: 'req-00000016', targetMachineId: TARGET });
    const again = await sep.provision({ requestId: 'req-00000016', targetMachineId: TARGET });
    expect(again.httpStatus).toBe(200);
    expect(again.record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
    allow = [{ entry: 'authToken', machineId: TARGET }, { entry: 'authToken', machineId: 'm_other' }];
    const changed = await sep.provision({ requestId: 'req-00000016', targetMachineId: 'm_other' });
    expect(changed.httpStatus).toBe(409);
    expect(changed.error).toBe('request-id-reused-for-a-different-request');
    expect(sends).toHaveLength(1);
  });

  it('a lost reply is UNKNOWN, blocks the target, survives a restart as unknown, and is never replayed', async () => {
    sendImpl = async (t, c) => { sends.push({ target: t, command: c }); throw new Error('socket hang up'); };
    const out = await build().provision({ requestId: 'req-00000017', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(202);
    expect(out.record?.state).toBe('unknown');
    sendImpl = async (t, c) => { sends.push({ target: t, command: c }); return { status: 200, ok: true, result: { stored: ['authToken'], dropped: [] } }; };
    const blocked = await build().provision({ requestId: 'req-00000018', targetMachineId: TARGET });
    expect(blocked.httpStatus).toBe(409);
    expect(blocked.error).toBe('target-has-unresolved-result');
    const repeat = await build().provision({ requestId: 'req-00000017', targetMachineId: TARGET });
    expect(repeat.record?.state).toBe('unknown');
    expect(sends).toHaveLength(1);
  });

  it('a crash after consume reads back as unknown (never as a fresh request)', async () => {
    const j = new ProvisionJournal(dir);
    j.put({ requestId: 'req-00000019', state: 'consumed', request: { targetMachineId: TARGET, entry: 'authToken' }, binding: { agentId: 'agent-x', sourceMachineId: SELF, targetMachineId: TARGET, targetKeyFingerprint: 'f', entry: 'authToken', leadGeneration: '7', sourceRevision: 'rev-1' }, createdAt: 'a', updatedAt: 'a' });
    const sep = build();
    expect(sep.get('req-00000019')?.state).toBe('unknown');
    expect((await sep.provision({ requestId: 'req-00000020', targetMachineId: TARGET })).error).toBe('target-has-unresolved-result');
    expect(sends).toHaveLength(0);
  });

  it('a failed journal write sends nothing (fail closed)', async () => {
    const journal = new ProvisionJournal(dir);
    journal.put = () => { throw new Error('disk full'); };
    const out = await build({ journal }).provision({ requestId: 'req-00000021', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(503);
    expect(sends).toHaveLength(0);
  });

  // r2 point 3: the consume record must be provably durable before any dispatch.
  it.each([
    ['a short write', { writeSync: (fd: number, buf: Buffer) => fs.writeSync(fd, buf.subarray(0, buf.length - 1)) }],
    ['a write that makes no progress', { writeSync: () => 0 }],
    ['a failed file fsync', { fsyncSync: (() => { throw new Error('EIO'); }) as (fd: number, target: string) => void }],
  ])('%s: zero sends, and the id is spent for good (never retried, never reused)', async (_l, io) => {
    // Every write fails the same way; on the success path the first durable write is the consume record.
    const journal = new ProvisionJournal(dir, { io: io as never });
    const out = await build({ journal }).provision({ requestId: 'req-00000030', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(503);
    expect(out.record?.state).toBe('refused');
    expect(sends).toHaveLength(0);
    const again = await build({ journal }).provision({ requestId: 'req-00000030', targetMachineId: TARGET });
    expect(again.record?.state).toBe('refused');
    expect(sends).toHaveLength(0);
  });

  it('a failed FOLDER fsync after the rename: zero sends, and the id is spent', async () => {
    const folder = path.join(dir, 'state', 'machine-local');
    const journal = new ProvisionJournal(dir, { io: { fsyncSync: (fd: number, target: string) => { if (target === folder) throw new Error('EIO'); fs.fsyncSync(fd); } } });
    const out = await build({ journal }).provision({ requestId: 'req-00000031', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(503);
    expect(sends).toHaveLength(0);
    expect(journal.get('req-00000031')?.state).toBe('refused');
    const again = await build({ journal }).provision({ requestId: 'req-00000031', targetMachineId: TARGET });
    expect(again.record?.state).toBe('refused');
    expect(sends).toHaveLength(0);
  });

  // r3 point 1: the journal folder is created on first use; its entry in state/ must be durable too.
  it('first use: a failed PARENT (state/) fsync sends nothing; a retry redoes the parent fsync and sends exactly once', async () => {
    const parent = path.join(dir, 'state');
    expect(fs.existsSync(path.join(parent, 'machine-local'))).toBe(false);
    const synced: string[] = [];
    let failParentOnce = true;
    const journal = new ProvisionJournal(dir, { io: { fsyncSync: (fd: number, target: string) => {
      synced.push(target);
      if (target === parent && failParentOnce) { failParentOnce = false; throw new Error('EIO'); }
      fs.fsyncSync(fd);
    } } });
    const out = await build({ journal }).provision({ requestId: 'req-parent-01', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(503);
    expect(out.error).toBe('journal-write-failed');
    expect(sends).toHaveLength(0);
    const parentSyncsAfterFailure = synced.filter((t) => t === parent).length;
    // The folder now exists; a retry must still fsync the parent, never assume it was done.
    const retry = await build({ journal }).provision({ requestId: 'req-parent-02', targetMachineId: TARGET });
    expect(retry.record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
    expect(synced.filter((t) => t === parent).length).toBeGreaterThan(parentSyncsAfterFailure);
    // And the retry id is single-use.
    expect((await build({ journal }).provision({ requestId: 'req-parent-02', targetMachineId: TARGET })).record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
  });

  // r3 point 2: in-memory state follows durability; a non-durable settlement stays unknown and blocks the pair.
  it('a failed settlement fsync after dispatch: GET answers unknown, and another id for the same pair sends nothing', async () => {
    let failDirs = false;
    const journal = new ProvisionJournal(dir, { io: { fsyncSync: (fd: number, target: string) => {
      if (failDirs && !target.endsWith('.tmp')) throw new Error('EIO');
      fs.fsyncSync(fd);
    } } });
    const inner = sendImpl;
    sendImpl = async (t, c) => { const r = await inner(t, c); failDirs = true; return r; };
    const sep = build({ journal });
    const out = await sep.provision({ requestId: 'req-settle-01', targetMachineId: TARGET });
    expect(sends).toHaveLength(1);
    expect(out.httpStatus).toBe(503);
    expect(out.record?.state).toBe('unknown');
    expect(sep.get('req-settle-01')?.state).toBe('unknown');
    expect(sep.get('req-settle-01')?.state).not.toBe('acknowledged');
    failDirs = false;
    const other = await sep.provision({ requestId: 'req-settle-02', targetMachineId: TARGET });
    expect(other.httpStatus).toBe(409);
    expect(other.error).toBe('target-has-unresolved-result');
    expect(sends).toHaveLength(1);
    // The same id answers its held state and never resends.
    expect((await sep.provision({ requestId: 'req-settle-01', targetMachineId: TARGET })).record?.state).toBe('unknown');
    expect(sends).toHaveLength(1);
  });

  it('a failed write leaves the in-memory view unchanged (state is published only after durability)', () => {
    const journal = new ProvisionJournal(dir, { io: { fsyncSync: (_fd: number, target: string) => { if (target === path.join(dir, 'state')) throw new Error('EIO'); } } });
    expect(() => journal.put({ requestId: 'req-mem-0001', state: 'refused', request: { targetMachineId: TARGET, entry: 'authToken' }, binding: null, createdAt: 'a', updatedAt: 'a' })).toThrow();
    expect(journal.get('req-mem-0001')).toBeNull();
    expect(journal.size()).toBe(0);
  });

  // r2 point 2: a spent id is never forgotten, however many records follow it.
  it('the first acknowledged id stays spent after 500+ later records and a restart: retry sends nothing', async () => {
    const first = await build().provision({ requestId: 'req-first-0001', targetMachineId: TARGET });
    expect(first.record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
    // 519 later records go into the file in one write; the last one goes through put(), which must drop nothing.
    const filler = (i: number): ProvisionRecord => ({ requestId: `filler-${String(i).padStart(6, '0')}`, state: 'refused', request: { targetMachineId: TARGET, entry: 'authToken' }, binding: null, reason: 'pair-not-allowed', createdAt: new Date(Date.now() + i).toISOString(), updatedAt: new Date(Date.now() + i).toISOString() });
    const file = path.join(dir, PROVISION_JOURNAL_FILE);
    const onDisk = JSON.parse(fs.readFileSync(file, 'utf8')) as { v: number; records: Record<string, ProvisionRecord> };
    for (let i = 0; i < 519; i++) onDisk.records[filler(i).requestId] = filler(i);
    fs.writeFileSync(file, JSON.stringify(onDisk));
    const j = new ProvisionJournal(dir);
    j.put(filler(519));
    expect(j.size()).toBe(521);
    const restarted = build(); // a new instance over the same journal file
    const retry = await restarted.provision({ requestId: 'req-first-0001', targetMachineId: TARGET });
    expect(retry.record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
  });

  it('at the record cap a NEW request is refused instead of dropping a spent id', async () => {
    const journal = new ProvisionJournal(dir, { maxRecords: 2 });
    await build({ journal }).provision({ requestId: 'req-cap-00001', targetMachineId: TARGET });
    allow = [{ entry: 'authToken', machineId: 'm_other' }];
    await build({ journal }).provision({ requestId: 'req-cap-00002', targetMachineId: TARGET }); // refused: pair-not-allowed (recorded)
    allow = [{ entry: 'authToken', machineId: TARGET }];
    const full = await build({ journal }).provision({ requestId: 'req-cap-00003', targetMachineId: TARGET });
    expect(full.httpStatus).toBe(503);
    expect(full.error).toBe('journal-full');
    expect(journal.get('req-cap-00001')?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
  });

  it('an unreadable journal refuses to construct (the route stays 503)', () => {
    fs.mkdirSync(path.dirname(path.join(dir, PROVISION_JOURNAL_FILE)), { recursive: true });
    fs.writeFileSync(path.join(dir, PROVISION_JOURNAL_FILE), '{not json');
    expect(() => new ProvisionJournal(dir)).toThrow();
  });

  it('classifies the peer answer: pre-handler refusal vs unknown', async () => {
    sendImpl = async () => ({ status: 403, ok: false, reason: 'unregistered-sender' });
    expect((await build().provision({ requestId: 'req-00000022', targetMachineId: TARGET })).record?.state).toBe('refused-by-peer');
    sendImpl = async () => ({ status: 500, ok: false, reason: 'handler-error' });
    expect((await build().provision({ requestId: 'req-00000023', targetMachineId: TARGET })).record?.state).toBe('unknown');
  });

  it('serializes concurrent requests for the same target + entry', async () => {
    let release!: () => void;
    sendImpl = async (t, c) => { sends.push({ target: t, command: c }); await new Promise<void>((r) => { release = r; }); return { status: 200, ok: true, result: { stored: ['authToken'] } }; };
    const sep = build();
    const first = sep.provision({ requestId: 'req-00000024', targetMachineId: TARGET });
    await vi.waitFor(() => expect(sends).toHaveLength(1), { timeout: 5000 }); // the first request is inside send
    const second = await sep.provision({ requestId: 'req-00000025', targetMachineId: TARGET });
    expect(second.httpStatus).toBe(409);
    release();
    expect((await first).record?.state).toBe('acknowledged');
    expect(sends).toHaveLength(1);
  });

  it('vaultMetadataRevision is metadata-only: null without a vault file, opaque otherwise', () => {
    expect(vaultMetadataRevision(dir)).toBeNull();
    fs.mkdirSync(path.join(dir, 'secrets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'secrets', 'config.secrets.enc'), 'ciphertext');
    expect(vaultMetadataRevision(dir)).toMatch(/^[0-9a-f]{24}$/);
  });
});

// r2 point 1: authority is read fresh from disk at every check; no cached value can authorize a send.
describe('allow file — read fresh at every check, never cached', () => {
  let dir: string;
  let peer: ReturnType<typeof peerKeys>;
  let sends: number;
  const allowPath = () => path.join(dir, SINGLE_ENTRY_PROVISION_ALLOW_FILE);
  const writeAllow = (v: unknown) => { fs.mkdirSync(path.dirname(allowPath()), { recursive: true }); fs.writeFileSync(allowPath(), JSON.stringify(v)); };

  function build(): SingleEntryProvision {
    return new SingleEntryProvision({
      agentId: 'agent-x',
      allowSetting: () => readProvisionAllowFile(dir),
      selfMachineId: () => SELF,
      lead: () => ({ holder: true, generation: '1' }),
      resolveTarget: () => ({ ok: true, target: { machineId: TARGET, url: 'https://worker.example', signingPublicKeyPem: 'K', encryptionPublicKeyB64: peer.pub } }),
      readEntry: () => VALUE,
      sourceRevision: () => 'rev-1',
      send: async () => { sends += 1; return { status: 200, ok: true, result: { stored: ['authToken'] } }; },
      journal: new ProvisionJournal(dir),
    });
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sep-allow-'));
    peer = peerKeys();
    sends = 0;
    writeAllow([{ entry: 'authToken', machineId: TARGET }]);
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/single-entry-provision.test.ts' }); });

  async function warm(sep: SingleEntryProvision): Promise<void> {
    expect(sep.enabled()).toBe(true);
    expect((await sep.provision({ requestId: 'warm-000001', targetMachineId: TARGET })).record?.state).toBe('acknowledged');
    expect(sends).toBe(1);
  }

  it('(a) the file deleted after a warm allow: zero further sends', async () => {
    const sep = build();
    await warm(sep);
    SafeFsExecutor.safeRmSync(allowPath(), { force: true, operation: 'tests/unit/single-entry-provision.test.ts' });
    const out = await sep.provision({ requestId: 'after-000001', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(503);
    expect(sends).toBe(1);
  });

  it('(b) invalid JSON after a warm allow: zero further sends', async () => {
    const sep = build();
    await warm(sep);
    fs.writeFileSync(allowPath(), '[{"entry":"authToken",');
    expect((await sep.provision({ requestId: 'after-000002', targetMachineId: TARGET })).httpStatus).toBe(503);
    expect(sends).toBe(1);
  });

  it('(c) the pair removed with the SAME mtime: zero further sends', async () => {
    // Pin the file to a whole-second mtime first: utimesSync cannot restore sub-millisecond precision,
    // so the before/after comparison is made at the precision a metadata cache would use.
    const sec = Math.floor(fs.statSync(allowPath()).mtimeMs / 1000);
    fs.utimesSync(allowPath(), sec, sec);
    const sep = build();
    await warm(sep);
    const before = fs.statSync(allowPath()).mtime.getTime();
    writeAllow([{ entry: 'authToken', machineId: 'm_other' }]);
    fs.utimesSync(allowPath(), sec, sec);
    expect(fs.statSync(allowPath()).mtime.getTime()).toBe(before);
    expect(before).toBe(sec * 1000);
    const out = await sep.provision({ requestId: 'after-000003', targetMachineId: TARGET });
    expect(out.httpStatus).toBe(403);
    expect(out.error).toBe('pair-not-allowed');
    expect(sends).toBe(1);
  });

  it('the pair removed between the request check and the recheck before consume: zero sends', async () => {
    let reads = 0;
    const sep = new SingleEntryProvision({
      agentId: 'agent-x',
      // 1: provision(), 2: first bind, 3: the recheck just before consume — the file changes before read 3.
      allowSetting: () => { reads += 1; if (reads === 3) writeAllow([]); return readProvisionAllowFile(dir); },
      selfMachineId: () => SELF,
      lead: () => ({ holder: true, generation: '1' }),
      resolveTarget: () => ({ ok: true, target: { machineId: TARGET, url: 'https://worker.example', signingPublicKeyPem: 'K', encryptionPublicKeyB64: peer.pub } }),
      readEntry: () => VALUE,
      sourceRevision: () => 'rev-1',
      send: async () => { sends += 1; return { status: 200, ok: true, result: { stored: ['authToken'] } }; },
      journal: new ProvisionJournal(dir),
    });
    const out = await sep.provision({ requestId: 'race-000001', targetMachineId: TARGET });
    expect(out.error).toBe('stale:pair-not-allowed');
    expect(sends).toBe(0);
  });

  it('a pair in .instar/config.json grants nothing: only the machine-local file counts', async () => {
    SafeFsExecutor.safeRmSync(allowPath(), { force: true, operation: 'tests/unit/single-entry-provision.test.ts' });
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ multiMachine: { secretSync: { singleEntryProvisionAllow: [{ entry: 'authToken', machineId: TARGET }] } } }));
    expect((await build().provision({ requestId: 'cfg-0000001', targetMachineId: TARGET })).httpStatus).toBe(503);
    expect(sends).toBe(0);
  });
});
