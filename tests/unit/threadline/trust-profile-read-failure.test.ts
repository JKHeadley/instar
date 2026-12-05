import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { InboundMessageGate } from '../../../src/threadline/InboundMessageGate.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
function fixture() {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-trust-read-'));
  dirs.push(stateDir);
  fs.mkdirSync(path.join(stateDir, 'threadline'));
  return { stateDir, file: path.join(stateDir, 'threadline/trust-profiles.json') };
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/trust-profile-read-failure.test.ts:cleanup' });
});

describe('trust records cannot silently become an empty pairing store', () => {
  it('allows the genuine first-run missing file', () => {
    const { stateDir } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    expect(manager.listProfiles()).toEqual([]);
    manager.flush();
  });
  it.each(['{unfinished', 'null', '{"profiles":[]}', '{"profiles":null}', '{"profiles":{"peer":null}}', JSON.stringify({ profiles: { peer: { agent: 'peer', level: 'administrator', source: 'user-granted', history: {}, allowedOperations: [], blockedOperations: [] } } })])('refuses damaged records and preserves the original bytes: %s', (body) => {
    const { stateDir, file } = fixture();
    fs.writeFileSync(file, body);
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/trust.*profiles|pairing records/i);
    expect(fs.readFileSync(file, 'utf8')).toBe(body);
  });
  it('does not treat an inaccessible audit as absent when profiles are missing', () => {
    const { stateDir, file } = fixture();
    const audit = path.join(stateDir, 'threadline/trust-audit.jsonl');
    const lstat = fs.lstatSync;
    const probe = vi.spyOn(fs, 'lstatSync').mockImplementation((...args) => {
      if (String(args[0]) === audit) throw Object.assign(new Error('fixture access denied'), { code: 'EACCES' });
      return Reflect.apply(lstat, fs, args);
    });
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/pairing records unavailable.*EACCES/i);
    expect(probe).toHaveBeenCalledWith(audit);
    expect(fs.existsSync(file)).toBe(false);
  });
  it.each(['allowedOperations', 'blockedOperations'] as const)('quarantines malformed entries in %s without discarding negative authority', (field) => {
    const { stateDir, file } = fixture();
    const body = JSON.stringify({ profiles: { old: {
      agent: 'old-agent', level: 'trusted', source: 'user-granted', history: {},
      allowedOperations: ['message'], blockedOperations: ['delete'], [field]: [null],
    } } });
    fs.writeFileSync(file, body);
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/invalid-profile-shape/);
    expect(fs.readFileSync(file, 'utf8')).toBe(body);
  });
  it('malformed restrictions on reload quarantine permission checks and mutations', () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    manager.setTrustLevel('peer', 'trusted', 'user-granted');
    manager.flush();
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    data.profiles.peer.blockedOperations = [null];
    const bad = JSON.stringify(data); fs.writeFileSync(file, bad);
    expect(() => manager.reload()).toThrow(/invalid-profile-shape/);
    expect(() => manager.checkPermission('peer', 'message')).toThrow(/pairing records unavailable/i);
    expect(() => manager.setTrustLevel('peer', 'autonomous', 'user-granted')).toThrow(/pairing records unavailable/i);
    manager.flush();
    expect(fs.readFileSync(file, 'utf8')).toBe(bad);
  });
  it('does not treat a dangling profiles link as a first-run absence', () => {
    const { stateDir, file } = fixture();
    const target = path.join(stateDir, 'missing-original-authority');
    fs.symlinkSync(target, file);
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/pairing records unavailable/i);
    expect(fs.lstatSync(file).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(file)).toBe(target);
    expect(fs.existsSync(target)).toBe(false);
  });
  it('a retained verified object cannot authorize after repaired records omit its peer', () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    expect(manager.markInviteVerified(fp, { peerIdentityPub: key, displayName: 'same-name', via: 'fixture' })).toBe(true);
    const retained = manager.getProfileByFingerprint(fp)!;
    expect(manager.isCredentialShareAllowedForProfile(retained)).toBe(true);
    fs.writeFileSync(file, '{damaged');
    expect(() => manager.reload()).toThrow(/pairing records unavailable/i);
    expect(() => manager.isCredentialShareAllowedForProfile(retained)).toThrow(/pairing records unavailable/i);
    fs.writeFileSync(file, JSON.stringify({ profiles: {} }));
    manager.reload();
    const replacementKey = generateIdentityKeyPair().publicKey.toString('hex');
    expect(manager.markInviteVerified(replacementKey.slice(0, 32), { peerIdentityPub: replacementKey, displayName: 'same-name', via: 'fixture' })).toBe(true);
    expect(manager.isCredentialShareAllowedForProfile(retained)).toBe(false);
    expect(manager.isCredentialShareAllowedByFingerprint(fp)).toBe(false);
    manager.flush();
  });
  it.each(['downgraded', 'key-changed', 'unchanged'] as const)('a retained profile follows current peer authority after repair: %s', (repair) => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    expect(manager.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' })).toBe(true);
    const retained = manager.getProfileByFingerprint(fp)!;
    manager.flush();
    const records = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, '{damaged');
    expect(() => manager.reload()).toThrow(/pairing records unavailable/i);
    if (repair === 'downgraded') records.profiles[fp].level = 'untrusted';
    if (repair === 'key-changed') records.profiles[fp].peerIdentityPub = generateIdentityKeyPair().publicKey.toString('hex');
    fs.writeFileSync(file, JSON.stringify(records));
    manager.reload();
    expect(manager.isCredentialShareAllowedForProfile(retained)).toBe(repair === 'unchanged');
    manager.flush();
  });
  it('ordinary inbound returns an explicit refusal during quarantine and recovers on the same gate', async () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    manager.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' });
    manager.flush();
    const valid = fs.readFileSync(file, 'utf8');
    const gate = new InboundMessageGate(manager, null);
    const message = { from: fp, content: { type: 'message', content: 'ordinary text' }, threadId: 'fixture-thread', messageId: 'fixture-message', timestamp: new Date().toISOString(), envelope: {} as never };
    try {
      expect((await gate.evaluate({ ...message, messageId: 'before' })).action).toBe('pass');
      fs.writeFileSync(file, '{damaged');
      expect(() => manager.reload()).toThrow(/pairing records unavailable/i);
      await expect(gate.evaluate({ ...message, messageId: 'during' })).resolves.toMatchObject({ action: 'block', reason: 'trust_profiles_unavailable', fingerprint: fp });
      expect(gate.getMetrics().blockedByTrust).toBe(1);
      fs.writeFileSync(file, valid); manager.reload();
      expect((await gate.evaluate({ ...message, messageId: 'after' })).action).toBe('pass');
      vi.spyOn(manager, 'getTrustLevelByFingerprint').mockImplementationOnce(() => { throw new Error('unrelated fixture failure'); });
      await expect(gate.evaluate({ ...message, messageId: 'unrelated' })).rejects.toThrow('unrelated fixture failure');
    } finally { gate.shutdown(); manager.flush(); }
  });
  it.each(['missing-pin', 'mismatched-pin', 'weak-pin', 'missing-fingerprint', 'paused', 'valid'] as const)('inbound credential eligibility requires current bound unpaused identity: %s', async (condition) => {
    const { stateDir, file } = fixture();
    const initial = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    initial.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' }); initial.flush();
    const records = JSON.parse(fs.readFileSync(file, 'utf8'));
    const row = records.profiles[fp];
    if (condition === 'missing-pin') delete row.peerIdentityPub;
    if (condition === 'mismatched-pin') row.peerIdentityPub = generateIdentityKeyPair().publicKey.toString('hex');
    if (condition === 'weak-pin') row.peerIdentityPub = '00'.repeat(32);
    if (condition === 'missing-fingerprint') delete row.fingerprint;
    if (condition === 'paused') row.invitePausedReason = 'owner paused';
    fs.writeFileSync(file, JSON.stringify(records));
    const manager = new AgentTrustManager({ stateDir });
    const gate = new InboundMessageGate(manager, null, { getVerifiedPairingConfig: () => ({ enabled: true, dryRun: false, credentialShareEnforced: true }) });
    try {
      const result = await gate.evaluate({ from: fp, content: { type: 'credential-share', content: 'fixture' }, threadId: 'fixture-thread', messageId: condition, timestamp: new Date().toISOString(), envelope: {} as never });
      expect(result.action).toBe(condition === 'valid' ? 'pass' : 'block');
      expect(manager.isCredentialShareAllowedForProfile(manager.getProfile(fp))).toBe(condition === 'valid');
      expect(manager.getProfile(fp)).not.toBeNull();
    } finally { gate.shutdown(); manager.flush(); }
  });
  it('disk damage before a scheduled flush is preserved even without a reload', () => {
    vi.useFakeTimers();
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    const fp = 'a'.repeat(32);
    manager.getOrCreateProfileByFingerprint(fp);
    manager.recordMessageReceivedByFingerprint(fp);
    const bad = '{damaged before dirty flush'; fs.writeFileSync(file, bad);
    expect(() => vi.advanceTimersByTime(6000)).not.toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe(bad);
    expect(() => manager.listProfiles()).toThrow(/pairing records unavailable/i);
    manager.flush();
  });
  it('changed backing bytes refuse a visible grant and its callback before mutation', () => {
    const { stateDir, file } = fixture(), changed = vi.fn();
    const manager = new AgentTrustManager({ stateDir, onTrustChange: changed });
    const retained = manager.getOrCreateProfile('peer'); manager.flush();
    const bad = '{damaged before grant'; fs.writeFileSync(file, bad);
    expect(() => manager.setTrustLevel('peer', 'trusted', 'user-granted')).toThrow(/pairing records unavailable/i);
    expect(retained.level).toBe('untrusted');
    expect(changed).not.toHaveBeenCalled();
    expect(fs.readFileSync(file, 'utf8')).toBe(bad);
    manager.flush();
  });
  it('a later inbound trust read also returns explicit refusal if backing bytes change mid-evaluation', async () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    manager.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' }); manager.flush();
    const allowed = manager.getAllowedOperationsByFingerprint.bind(manager);
    vi.spyOn(manager, 'getAllowedOperationsByFingerprint').mockImplementationOnce((peer) => {
      fs.writeFileSync(file, '{changed between inbound reads');
      return allowed(peer);
    });
    const gate = new InboundMessageGate(manager, null);
    try {
      await expect(gate.evaluate({ from: fp, content: { type: 'message', content: 'fixture' }, threadId: 'fixture-thread', messageId: 'late-change', timestamp: new Date().toISOString(), envelope: {} as never }))
        .resolves.toMatchObject({ action: 'block', reason: 'trust_profiles_unavailable' });
      expect(fs.readFileSync(file, 'utf8')).toBe('{changed between inbound reads');
    } finally { gate.shutdown(); manager.flush(); }
  });
  it('refuses an unreadable file without replacing it', () => {
    const { stateDir, file } = fixture();
    fs.mkdirSync(file);
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/trust.*profiles|pairing records/i);
    expect(fs.statSync(file).isDirectory()).toBe(true);
  });
  it('quarantines already-loaded profiles when a reload cannot read them', () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    manager.getOrCreateProfile('known-agent');
    manager.flush();
    fs.writeFileSync(file, '{unfinished');
    expect(() => manager.reload()).toThrow(/trust.*profiles|pairing records/i);
    expect(() => manager.listProfiles()).toThrow(/pairing records unavailable/i);
    expect(() => manager.setTrustLevel('known-agent', 'trusted', 'user-granted')).toThrow(/pairing records unavailable/i);
    manager.flush();
    expect(fs.readFileSync(file, 'utf8')).toBe('{unfinished');
  });
  it('quarantines a disappeared established file, and resumes only after valid reload', () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    manager.getOrCreateProfile('known-agent');
    manager.flush();
    const valid = fs.readFileSync(file, 'utf8');
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'tests/unit/threadline/trust-profile-read-failure.test.ts:disappear' });
    expect(() => manager.reload()).toThrow(/pairing records unavailable/i);
    expect(() => manager.getOrCreateProfile('stranger')).toThrow(/pairing records unavailable/i);
    manager.flush();
    expect(fs.existsSync(file)).toBe(false);
    fs.writeFileSync(file, valid);
    manager.reload();
    expect(manager.listProfiles().map(p => p.agent)).toEqual(['known-agent']);
    manager.flush();
  });
  it('an already scheduled dirty timer cannot overwrite the failed reload', () => {
    vi.useFakeTimers();
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    manager.getOrCreateProfileByFingerprint('a'.repeat(32), 'pending-save');
    manager.recordMessageReceivedByFingerprint('a'.repeat(32));
    fs.writeFileSync(file, '{damaged-private-content');
    expect(() => manager.reload()).toThrow(/invalid-json/);
    expect(() => vi.advanceTimersByTime(6000)).not.toThrow();
    expect(fs.readFileSync(file, 'utf8')).toBe('{damaged-private-content');
    manager.flush();
  });
  it('a restart with surviving trust audit cannot mistake a lost profile file for new state', () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    manager.setTrustLevel('known-agent', 'trusted', 'user-granted');
    manager.flush();
    SafeFsExecutor.safeUnlinkSync(file, { operation: 'tests/unit/threadline/trust-profile-read-failure.test.ts:lost-store' });
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/pairing records unavailable/i);
    expect(fs.existsSync(file)).toBe(false);
  });
  it('a retained verified profile cannot authorize credentials or new pairing while quarantined', () => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex');
    const fp = key.slice(0, 32);
    expect(manager.markInviteVerified(fp, { peerIdentityPub: key, via: 'operator-test' })).toBe(true);
    const retained = manager.getProfileByFingerprint(fp)!;
    expect(manager.isCredentialShareAllowedForProfile(retained)).toBe(true);
    fs.writeFileSync(file, '{damaged');
    expect(() => manager.reload()).toThrow(/pairing records unavailable/i);
    expect(() => manager.isCredentialShareAllowedForProfile(retained)).toThrow(/pairing records unavailable/i);
    expect(() => manager.markInviteVerified(fp, { peerIdentityPub: key, via: 'operator-test' })).toThrow(/pairing records unavailable/i);
    manager.flush();
    expect(fs.readFileSync(file, 'utf8')).toBe('{damaged');
  });
  it('accepts legacy required fields without newer optional pairing metadata', () => {
    const { stateDir, file } = fixture();
    fs.writeFileSync(file, JSON.stringify({ profiles: { old: {
      agent: 'old-agent', level: 'untrusted', source: 'setup-default', history: {}, allowedOperations: ['message'], blockedOperations: ['message', 'custom-legacy-operation'],
    } } }));
    const manager = new AgentTrustManager({ stateDir });
    expect(manager.getProfile('old')?.agent).toBe('old-agent');
    expect(manager.getProfile('old')?.pairingState).toBeUndefined();
    expect(manager.getProfile('old')?.blockedOperations).toEqual(['message', 'custom-legacy-operation']);
    expect(manager.checkPermission('old', 'message')).toBe(false);
    manager.flush();
  });
});


describe('verified profile entry and unique identity boundaries', () => {
  it.each(['startup', 'reload', 'flush'] as const)('preserves a live profile link and its target at %s', (boundary) => {
    const { stateDir, file } = fixture();
    const manager = new AgentTrustManager({ stateDir });
    manager.setTrustLevel('peer', 'trusted', 'user-granted'); manager.flush();
    if (boundary === 'flush') manager.recordMessageReceived('peer');
    const target = file + '.original';
    fs.renameSync(file, target); const original = fs.readFileSync(target);
    fs.symlinkSync(target, file);
    try {
      if (boundary === 'startup') expect(() => new AgentTrustManager({ stateDir })).toThrow(/pairing records unavailable/i);
      else if (boundary === 'reload') expect(() => manager.reload()).toThrow(/pairing records unavailable/i);
      else { manager.flush(); expect(() => manager.listProfiles()).toThrow(/pairing records unavailable/i); }
      expect(fs.lstatSync(file).isSymbolicLink()).toBe(true);
      expect(fs.readlinkSync(file)).toBe(target);
      expect(fs.readFileSync(target)).toEqual(original);
    } finally { manager.flush(); }
  });

  it('refuses a directory profile entry without modifying it', () => {
    const { stateDir, file } = fixture(); fs.mkdirSync(file);
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/pairing records unavailable/i);
    expect(fs.lstatSync(file).isDirectory()).toBe(true);
  });

  it.each(['verified-first', 'revoked-first', 'mixed-case'] as const)('refuses conflicting normalized fingerprint owners: %s', (order) => {
    const { stateDir, file } = fixture();
    const initial = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    initial.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' }); initial.flush();
    const verified = JSON.parse(fs.readFileSync(file, 'utf8')).profiles[fp];
    const revoked = { ...verified, level: 'untrusted', source: 'setup-default', pairingState: 'verification-failed' };
    if (order === 'mixed-case') revoked.fingerprint = fp.toUpperCase();
    const profiles = order === 'revoked-first' ? { [fp]: revoked, legacy: verified } : { legacy: verified, [fp]: revoked };
    const bytes = JSON.stringify({ profiles }); fs.writeFileSync(file, bytes);
    expect(() => new AgentTrustManager({ stateDir })).toThrow(/duplicate-fingerprint/);
    expect(() => initial.reload()).toThrow(/duplicate-fingerprint/);
    expect(() => initial.checkPermission(fp, 'credential-share')).toThrow(/pairing records unavailable/i);
    initial.flush(); expect(fs.readFileSync(file, 'utf8')).toBe(bytes);
  });

  it('preserves unique legacy names and missing fingerprints without inventing credential authority', () => {
    const { stateDir, file } = fixture();
    const initial = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    initial.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' }); initial.flush();
    const row = JSON.parse(fs.readFileSync(file, 'utf8')).profiles[fp];
    const missing = { ...row }; delete missing.fingerprint;
    fs.writeFileSync(file, JSON.stringify({ profiles: { legacy: row, older: missing } }));
    const manager = new AgentTrustManager({ stateDir });
    try {
      expect(manager.isCredentialShareAllowedForProfile(manager.getProfile('legacy'))).toBe(true);
      expect(manager.getProfile('older')).not.toBeNull();
      expect(manager.isCredentialShareAllowedForProfile(manager.getProfile('older'))).toBe(false);
    } finally { manager.flush(); }
  });

  it.each(['quarantine', 'other-error'] as const)('classifies uncertainty first detected inside credential lookup: %s', async (kind) => {
    const { stateDir, file } = fixture(); const manager = new AgentTrustManager({ stateDir });
    const key = generateIdentityKeyPair().publicKey.toString('hex'), fp = key.slice(0, 32);
    manager.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' }); manager.flush();
    const lookup = manager.isCredentialShareAllowedByFingerprint.bind(manager);
    vi.spyOn(manager, 'isCredentialShareAllowedByFingerprint').mockImplementationOnce((fingerprint) => {
      if (kind === 'other-error') throw new Error('credential fixture uncertainty');
      fs.writeFileSync(file, '{changed-at-credential-lookup'); return lookup(fingerprint);
    });
    const gate = new InboundMessageGate(manager, null, { getVerifiedPairingConfig: () => ({ enabled: true, dryRun: false, credentialShareEnforced: true }) });
    try {
      const result = await gate.evaluate({ from: fp, content: { type: 'credential-share', content: 'fixture' }, threadId: 'fixture', messageId: kind, timestamp: new Date().toISOString(), envelope: {} as never });
      expect(result).toMatchObject({ action: 'block', reason: kind === 'quarantine' ? 'trust_profiles_unavailable' : 'credential_not_mutually_verified' });
      expect(gate.getMetrics()).toMatchObject({ blocked: 1, blockedByTrust: kind === 'quarantine' ? 1 : 0, credentialBlocked: kind === 'quarantine' ? 0 : 1 });
    } finally { gate.shutdown(); manager.flush(); }
  });
});
