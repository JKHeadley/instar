import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeFingerprint } from '@sagemindai/threadline-core';
import { BackupManager } from '../../src/core/BackupManager.js';
import { readRestoreMarker } from '../../src/core/restoreMarker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';
import { generateIdentityKeyPair, sign, verify } from '../../src/threadline/ThreadlineCrypto.js';
import { invitePinnedKey } from '../../src/threadline/encryptToPinned.js';
import { shouldRefuseDowngradedPlaintext } from '../../src/threadline/refuseDowngrade.js';
import { resolveRelayUnknownSenderTrust } from '../../src/threadline/relayUnknownSenderTrust.js';

const file = 'threadline/trust-profiles.json';
const invite = 'threadline/pairing-invites.json';
const peer = generateIdentityKeyPair();
const fp = computeFingerprint(peer.publicKey);
const key = peer.publicKey.toString('hex');
const pairing = { peerIdentityPub: key, via: 'test', displayName: 'Harbour' };
let root: string;
let home: string;
let trust: AgentTrustManager;
const opened: AgentTrustManager[] = [];

function open(stateDir: string) {
  const tm = new AgentTrustManager({ stateDir });
  opened.push(tm);
  return tm;
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'trust-restore-'));
  home = path.join(root, 'original');
  fs.mkdirSync(home);
  trust = open(home);
  expect(trust.markInviteVerified(fp, pairing)).toBe(true);
  expect(trust.markEncryptedSeen(fp, key)).toBe(true);
  trust.recordMessageReceivedByFingerprint(fp);
  trust.blockOperation(fp, 'ping');
  trust.flush();
});

afterEach(() => {
  for (const tm of opened.splice(0)) tm.flush();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/trust-profile-restore.test.ts' });
});

// Include the file explicitly here so the old restore is exercised even before defaults change.
function recover(existing?: string) {
  const source = new BackupManager(home, { includeFiles: [file] });
  const snapshot = source.createSnapshot('manual');
  expect(snapshot.files).toContain(file);
  expect(trust.markVerificationFailed(fp, 'withdrawn after snapshot')).toBe(true);
  const dest = path.join(root, 'replacement');
  const backup = new BackupManager(dest);
  fs.mkdirSync(path.join(dest, 'backups'), { recursive: true });
  fs.cpSync(source.getSnapshotPath(snapshot.id), backup.getSnapshotPath(snapshot.id), { recursive: true });
  if (existing !== undefined) {
    fs.mkdirSync(path.join(dest, 'threadline'));
    fs.writeFileSync(path.join(dest, file), existing);
  }
  backup.restoreSnapshot(snapshot.id);
  return dest;
}

describe('trust profiles after machine loss', () => {
  it('includes trust profiles by default even with a custom list', () => {
    expect(new BackupManager(home).createSnapshot('manual').files).toContain(file);
    expect(new BackupManager(home, { includeFiles: ['notes.md'] }).createSnapshot('manual').files).toContain(file);
  });

  it('excludes pairing invites even when the whole directory is requested', () => {
    fs.writeFileSync(path.join(home, invite), '{}');
    const snap = new BackupManager(home, { includeFiles: [invite, 'threadline/'] }).createSnapshot('manual');
    expect(snap.files).not.toContain(invite);
  });

  it('a signed contact after withdrawal cannot renew the saved grant or pairing', () => {
    expect(trust.checkPermission(fp, 'data-share')).toBe(true);
    const tm = open(recover());
    const message = Buffer.from('Is the harbour open?');
    const signature = sign(peer.privateKey, message);
    expect(verify(peer.publicKey, message, signature)).toBe(true);
    tm.recordMessageReceivedByFingerprint(computeFingerprint(peer.publicKey));
    const row = tm.getProfileByFingerprint(fp)!;
    expect(row.level).toBe('untrusted');
    expect(row.source).toBe('setup-default');
    expect(row.allowedOperations).toEqual([]);
    expect(row).toMatchObject({
      restoredEvidence: { source: 'mutual-verified', level: 'trusted', pairingMethod: 'invite' },
    });
    expect(row.history.messagesReceived).toBe(2);
    expect(row.pairingState).toBeUndefined();
    expect(row.pairingMethod).toBeUndefined();
    expect(row.pairingId).toBeUndefined();
    expect(invitePinnedKey(tm, fp)).toBeNull();
    expect(tm.checkPermission(fp, 'data-share')).toBe(false);
    expect(tm.getAllowedOperationsByFingerprint(fp)).not.toContain('message');
    expect(resolveRelayUnknownSenderTrust(tm, fp, 'chat').allowed).toBe(false);
    expect(tm.setTrustLevelByFingerprint(fp, 'verified', 'user-granted')).toBe(true);
    expect(resolveRelayUnknownSenderTrust(tm, fp, 'chat').allowed).toBe(true);
    expect(invitePinnedKey(tm, fp)).toBeNull();
  });

  it('blocks apply immediately and survive a fresh grant', () => {
    const tm = open(recover());
    expect(tm.checkPermission(fp, 'ping')).toBe(false);
    expect(tm.setTrustLevelByFingerprint(fp, 'trusted', 'user-granted')).toBe(true);
    expect(tm.checkPermission(fp, 'ping')).toBe(false);
  });

  it('only a fresh same-key pairing reactivates the encrypted contact restriction', () => {
    const tm = open(recover());
    const deps = { trustManager: tm, mode: () => ({ enabled: true, dryRun: false }) };
    expect(invitePinnedKey(tm, fp)).toBeNull();
    expect(shouldRefuseDowngradedPlaintext(deps, fp, 'chat')).toBe(false);
    expect(tm.markInviteVerified(fp, pairing)).toBe(true);
    expect(shouldRefuseDowngradedPlaintext(deps, fp, 'chat')).toBe(true);
    const other = generateIdentityKeyPair().publicKey;
    expect(tm.recordPendingVerification(fp, {
      peerIdentityPub: other.toString('hex'), pairingId: 'fresh', sasWords: [], sasFingerprint: 'test',
      ownFp: computeFingerprint(generateIdentityKeyPair().publicKey),
    })).toBe(true);
    expect(tm.getProfileByFingerprint(fp)?.encryptedSeenAt).toBeUndefined();
  });

  it('warns once and restores the other files when the saved trust list is damaged', () => {
    fs.writeFileSync(path.join(home, 'MEMORY.md'), 'Remember the harbour');
    fs.writeFileSync(path.join(home, file), '{"profiles":');
    fs.writeFileSync(path.join(home, 'preferences.json'), '{"theme":"dark"}');
    const source = new BackupManager(home, { includeFiles: [file, 'preferences.json'] });
    const snapshot = source.createSnapshot('manual');
    expect(snapshot.files.indexOf(file)).toBeGreaterThan(snapshot.files.indexOf('MEMORY.md'));
    expect(snapshot.files.indexOf('preferences.json')).toBeGreaterThan(snapshot.files.indexOf(file));
    const dest = path.join(root, 'replacement');
    const backup = new BackupManager(dest);
    fs.mkdirSync(path.join(dest, 'backups'), { recursive: true });
    fs.cpSync(source.getSnapshotPath(snapshot.id), backup.getSnapshotPath(snapshot.id), { recursive: true });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      backup.restoreSnapshot(snapshot.id);
      expect(fs.existsSync(path.join(dest, file))).toBe(false);
      expect(fs.readFileSync(path.join(dest, 'MEMORY.md'), 'utf8')).toBe('Remember the harbour');
      expect(fs.readFileSync(path.join(dest, 'preferences.json'), 'utf8')).toBe('{"theme":"dark"}');
      expect(readRestoreMarker(dest)?.snapshotId).toBe(snapshot.id);
      expect(warning.mock.calls).toEqual([['The backup’s trust list could not be read. Saved blocks were skipped. The rest of the restore will continue.']]);
    } finally {
      warning.mockRestore();
    }
  });

  it('leaves an existing trust file byte for byte unchanged', () => {
    const existing = '{"profiles":{},"updatedAt":"2026-12-01T00:00:00Z"}\n';
    expect(fs.readFileSync(path.join(recover(existing), file), 'utf8')).toBe(existing);
  });

  it('leaves an unreadable trust record byte for byte unchanged', () => {
    const broken = '{"profiles":';
    expect(fs.readFileSync(path.join(recover(broken), file), 'utf8')).toBe(broken);
  });
});
