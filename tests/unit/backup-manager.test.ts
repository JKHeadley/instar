/**
 * Unit tests for BackupManager — snapshot and restore agent state.
 *
 * Tests:
 * - Snapshot creation with files and directories
 * - Snapshot listing sorted by date
 * - Snapshot restore with file recovery
 * - Config.json exclusion (security)
 * - Secrets directory exclusion (security)
 * - Manifest integrity hash validation
 * - Session guard prevents restore during active sessions
 * - Auto-snapshot debouncing (30 min)
 * - Auto-snapshot disabled when config.enabled = false
 * - Pruning old snapshots beyond maxSnapshots
 * - Snapshot ID validation (format + path traversal)
 * - getSnapshotPath throws on invalid ID
 * - Restore creates pre-restore backup
 * - Restore of the oldest snapshot, and of one with a missing file
 * - Restore throws on tampered manifest
 * - Restore throws on missing snapshot
 * - Empty state dir produces empty snapshot
 * - Directory entries in includeFiles
 * - Custom config overrides defaults
 */

import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { BackupManager } from '../../src/core/BackupManager.js';
import { restoreMarkerFile } from '../../src/core/restoreMarker.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-backup-test-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/backup-manager.test.ts:38' });
}

describe('BackupManager', () => {
  let stateDir: string;

  beforeEach(() => {
    stateDir = createTempDir();
    // Create some state files
    fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# Agent Identity\nI am a test agent.');
    fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), '# Memory\nSome memories here.');
    fs.writeFileSync(path.join(stateDir, 'jobs.json'), JSON.stringify({ jobs: [] }));
    fs.writeFileSync(path.join(stateDir, 'users.json'), JSON.stringify({ users: [] }));
    // Create relationships directory
    fs.mkdirSync(path.join(stateDir, 'relationships'));
    fs.writeFileSync(path.join(stateDir, 'relationships', 'alice.json'), JSON.stringify({ name: 'alice' }));
    fs.writeFileSync(path.join(stateDir, 'relationships', 'bob.json'), JSON.stringify({ name: 'bob' }));
  });

  afterEach(() => {
    cleanup(stateDir);
    vi.restoreAllMocks();
  });

  describe('createSnapshot', () => {
    it('retains a normal backup source and omits private imports in ordinary and point-in-time snapshots', () => {
      const imports = path.join(stateDir, 'history-acquisition');
      fs.mkdirSync(imports, { mode: 0o700 });
      const db = path.join(imports, 'jobs.sqlite');
      fs.writeFileSync(db, 'fixture', { mode: 0o600 });
      fs.symlinkSync(imports, path.join(stateDir, 'alias-dir'));
      fs.symlinkSync(db, path.join(stateDir, 'alias-file.sqlite'));
      fs.linkSync(db, path.join(stateDir, 'linked.sqlite'));
      const manager = new BackupManager(stateDir, { includeFiles: [
        'AGENT.md', 'history-acquisition/', 'alias-dir/', 'alias-file.sqlite', 'linked.sqlite',
        'relationships/../history-acquisition/jobs.sqlite',
      ] });
      const staged = manager.stageSqliteFiles();
      try {
        expect(Object.keys(staged.sources)).toEqual([]);
        for (const options of [undefined, { stagedSources: staged.sources }]) {
          const snapshot = manager.createSnapshot('manual', options);
          expect(snapshot.files).toContain('AGENT.md');
          expect(snapshot.files.some(name => name.includes('alias') || name.includes('sqlite'))).toBe(false);
        }
      } finally { manager.removeStaging(staged.dir); }
    });

    it('creates a snapshot with all included files', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.id).toMatch(/^\d{4}-\d{2}-\d{2}T\d{6}Z(-\d+)?$/);
      expect(snapshot.trigger).toBe('manual');
      expect(snapshot.files).toContain('AGENT.md');
      expect(snapshot.files).toContain('MEMORY.md');
      expect(snapshot.files).toContain('jobs.json');
      expect(snapshot.files).toContain('users.json');
      expect(snapshot.files).toContain('relationships/alice.json');
      expect(snapshot.files).toContain('relationships/bob.json');
      expect(snapshot.totalBytes).toBeGreaterThan(0);
      expect(snapshot.integrityHash).toBeDefined();
      expect(snapshot.createdAt).toBeDefined();
    });

    it('writes manifest.json to snapshot directory', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      const manifestPath = path.join(stateDir, 'backups', snapshot.id, 'manifest.json');
      expect(fs.existsSync(manifestPath)).toBe(true);

      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      expect(manifest.id).toBe(snapshot.id);
      expect(manifest.files).toEqual(snapshot.files);
    });

    it('copies actual file contents to snapshot', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      const snapshotAgentMd = path.join(stateDir, 'backups', snapshot.id, 'AGENT.md');
      expect(fs.readFileSync(snapshotAgentMd, 'utf-8')).toBe('# Agent Identity\nI am a test agent.');

      const snapshotRelAlice = path.join(stateDir, 'backups', snapshot.id, 'relationships', 'alice.json');
      expect(JSON.parse(fs.readFileSync(snapshotRelAlice, 'utf-8'))).toEqual({ name: 'alice' });
    });

    it('skips files that do not exist', () => {
      // USER.md doesn't exist in our setup
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files).not.toContain('USER.md');
    });

    it('creates backups directory if it does not exist', () => {
      const manager = new BackupManager(stateDir);
      expect(fs.existsSync(path.join(stateDir, 'backups'))).toBe(false);

      manager.createSnapshot('manual');
      expect(fs.existsSync(path.join(stateDir, 'backups'))).toBe(true);
    });
  });

  describe('security: blocked files', () => {
    it('never backs up config.json even if in includeFiles', () => {
      fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ secret: 'key123' }));

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const manager = new BackupManager(stateDir, {
        includeFiles: ['AGENT.md', 'config.json'],
      });
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files).not.toContain('config.json');
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Skipping blocked file: config.json'));
    });

    it('never backs up secrets directory even if in includeFiles', () => {
      fs.mkdirSync(path.join(stateDir, 'secrets'));
      fs.writeFileSync(path.join(stateDir, 'secrets', 'key.pem'), 'secret-key');

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const manager = new BackupManager(stateDir, {
        includeFiles: ['AGENT.md', 'secrets/'],
      });
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files.some(f => f.startsWith('secrets/'))).toBe(false);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Skipping blocked file: secrets/'));
    });

    it('never backs up machine directory even if in includeFiles', () => {
      fs.mkdirSync(path.join(stateDir, 'machine'));
      fs.writeFileSync(path.join(stateDir, 'machine', 'identity.json'), '{}');

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const manager = new BackupManager(stateDir, {
        includeFiles: ['AGENT.md', 'machine/'],
      });
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files.some(f => f.startsWith('machine/'))).toBe(false);
    });

    // ── BLOCKED_PATH_PREFIXES ─────────────────────────────────────
    //
    // The equality-semantic BLOCKED_FILES set cannot catch arbitrary paths
    // under .instar/secrets/ — it only blocks on literal matches like
    // 'secrets' or 'config.json'. A user or migrator adding an entry like
    // '.instar/secrets/pr-gate/tokens.json' would slip past. The
    // BLOCKED_PATH_PREFIXES set closes that hole with startsWith semantics.
    it('never backs up paths under .instar/secrets/ prefix even if in includeFiles', () => {
      fs.mkdirSync(path.join(stateDir, '.instar', 'secrets', 'pr-gate'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, '.instar', 'secrets', 'pr-gate', 'tokens.json'), '{"t": "sekrit"}');
      fs.writeFileSync(path.join(stateDir, '.instar', 'secrets', 'canary-keys.json'), '{"k": "x"}');

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const manager = new BackupManager(stateDir, {
        includeFiles: ['AGENT.md', '.instar/secrets/pr-gate/tokens.json', '.instar/secrets/canary-keys.json'],
      });
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files).toContain('AGENT.md');
      expect(snapshot.files.some(f => f.includes('.instar/secrets/'))).toBe(false);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Skipping blocked-prefix path: .instar/secrets/pr-gate/tokens.json'));
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Skipping blocked-prefix path: .instar/secrets/canary-keys.json'));
    });

    it('prefix blocklist handles redundant path segments via path.normalize', () => {
      fs.mkdirSync(path.join(stateDir, '.instar', 'secrets', 'pr-gate'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, '.instar', 'secrets', 'pr-gate', 'server-secrets.json'), '{}');

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const manager = new BackupManager(stateDir, {
        includeFiles: ['AGENT.md', '.instar/./secrets/pr-gate/server-secrets.json'],
      });
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files.some(f => f.includes('.instar/secrets/'))).toBe(false);
      expect(warnSpy).toHaveBeenCalled();
    });

    it('never backs up machine-local subscription authority or login evidence', () => {
      fs.mkdirSync(path.join(stateDir, 'state', 'subscription-pool'), { recursive: true });
      fs.mkdirSync(path.join(stateDir, 'state', 'subscription-login-ledger'), { recursive: true });
      fs.mkdirSync(path.join(stateDir, 'state', 'subscription-relogin'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'state', 'subscription-pool', 'accounts.json'), '{}');
      fs.writeFileSync(path.join(stateDir, 'state', 'subscription-login-ledger', 'ledger.db'), 'sqlite');
      fs.writeFileSync(path.join(stateDir, 'state', 'subscription-login-ledger-refusals.json'), '{}');
      fs.writeFileSync(path.join(stateDir, 'state', 'subscription-relogin', 'repairs.db'), 'sqlite');
      const manager = new BackupManager(stateDir, { includeFiles: [
        'state/subscription-pool/accounts.json',
        'state/subscription-login-ledger/ledger.db',
        'state/subscription-login-ledger-refusals.json',
        'state/subscription-relogin/repairs.db',
      ] });
      const snapshot = manager.createSnapshot('manual');
      expect(snapshot.files.some((file) => file.includes('subscription-pool'))).toBe(false);
      expect(snapshot.files.some((file) => file.includes('subscription-login-ledger'))).toBe(false);
      expect(snapshot.files.some((file) => file.includes('subscription-relogin'))).toBe(false);
    });

    it('DEFAULT_CONFIG.includeFiles contains no entries under .instar/secrets/', () => {
      // Defense in depth: even if a bug adds a secrets-path entry to the
      // defaults, this test catches it before any agent snapshots secrets.
      const manager = new BackupManager(stateDir);
      // Access the effective defaults via a snapshot of an empty stateDir —
      // we don't care what files are there, we care that no default path
      // is under .instar/secrets/.
      const defaults = (manager as unknown as { config: { includeFiles: string[] } }).config.includeFiles;
      for (const entry of defaults) {
        expect(path.normalize(entry).startsWith('.instar/secrets/')).toBe(false);
      }
    });
  });

  describe('listSnapshots', () => {
    it('returns empty array when no backups exist', () => {
      const manager = new BackupManager(stateDir);
      expect(manager.listSnapshots()).toEqual([]);
    });

    it('lists snapshots sorted by date (newest first)', () => {
      const manager = new BackupManager(stateDir);

      // Create multiple snapshots with slight delay
      const snap1 = manager.createSnapshot('manual');
      // Manually adjust the createdAt for ordering
      const snap1Dir = path.join(stateDir, 'backups', snap1.id);
      const manifest1 = JSON.parse(fs.readFileSync(path.join(snap1Dir, 'manifest.json'), 'utf-8'));
      manifest1.createdAt = '2025-01-01T00:00:00.000Z';
      fs.writeFileSync(path.join(snap1Dir, 'manifest.json'), JSON.stringify(manifest1));

      const snap2 = manager.createSnapshot('auto-session');
      const snap2Dir = path.join(stateDir, 'backups', snap2.id);
      const manifest2 = JSON.parse(fs.readFileSync(path.join(snap2Dir, 'manifest.json'), 'utf-8'));
      manifest2.createdAt = '2025-06-01T00:00:00.000Z';
      fs.writeFileSync(path.join(snap2Dir, 'manifest.json'), JSON.stringify(manifest2));

      const list = manager.listSnapshots();
      expect(list.length).toBe(2);
      // Newest first
      expect(new Date(list[0].createdAt).getTime()).toBeGreaterThanOrEqual(new Date(list[1].createdAt).getTime());
    });

    it('skips directories without valid manifest', () => {
      const manager = new BackupManager(stateDir);
      manager.createSnapshot('manual');

      // Create a bogus directory in backups
      fs.mkdirSync(path.join(stateDir, 'backups', '2025-01-01T000000Z'), { recursive: true });
      // No manifest.json inside

      const list = manager.listSnapshots();
      expect(list.length).toBe(1); // Only the real one
    });

    it('skips directories with invalid name format', () => {
      const manager = new BackupManager(stateDir);
      manager.createSnapshot('manual');

      // Create directory with bad name
      const badDir = path.join(stateDir, 'backups', 'not-a-snapshot');
      fs.mkdirSync(badDir, { recursive: true });
      fs.writeFileSync(path.join(badDir, 'manifest.json'), '{}');

      const list = manager.listSnapshots();
      expect(list.length).toBe(1);
    });

    it('skips corrupted manifest JSON', () => {
      const manager = new BackupManager(stateDir);
      const snap = manager.createSnapshot('manual');

      // Corrupt the manifest
      const manifestPath = path.join(stateDir, 'backups', snap.id, 'manifest.json');
      fs.writeFileSync(manifestPath, 'not valid json{{{');

      const list = manager.listSnapshots();
      expect(list.length).toBe(0);
    });
  });

  describe('restoreSnapshot', () => {
    it('restores files from a snapshot', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      // Modify the original file
      fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# Modified Agent');
      expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf-8')).toBe('# Modified Agent');

      // Restore
      manager.restoreSnapshot(snapshot.id);

      // Original content should be back
      expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf-8')).toBe('# Agent Identity\nI am a test agent.');
    });

    it('round-trips class-review state but excludes origin-local claim evidence', () => {
      fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'class-reviews.db'), 'sqlite-main');
      fs.writeFileSync(path.join(stateDir, 'class-reviews.db-wal'), 'sqlite-wal');
      fs.writeFileSync(path.join(stateDir, 'logs', 'completion-claim-audit.jsonl'), '{"flagged":false}\n');
      fs.writeFileSync(path.join(stateDir, 'logs', 'completion-claim-stats.json'), '{"candidateTurns":1}\n');
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');
      expect(snapshot.files).toEqual(expect.arrayContaining([
        'class-reviews.db', 'class-reviews.db-wal',
      ]));
      expect(snapshot.files).not.toEqual(expect.arrayContaining([
        'logs/completion-claim-audit.jsonl', 'logs/completion-claim-stats.json',
      ]));
      fs.writeFileSync(path.join(stateDir, 'class-reviews.db'), 'corrupt');
      fs.writeFileSync(path.join(stateDir, 'logs', 'completion-claim-stats.json'), '{}');
      manager.restoreSnapshot(snapshot.id);
      expect(fs.readFileSync(path.join(stateDir, 'class-reviews.db'), 'utf8')).toBe('sqlite-main');
      expect(fs.readFileSync(path.join(stateDir, 'logs', 'completion-claim-stats.json'), 'utf8')).toBe('{}');
    });

    it('creates a pre-restore backup before restoring', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      const beforeCount = manager.listSnapshots().length;
      manager.restoreSnapshot(snapshot.id);
      const afterCount = manager.listSnapshots().length;

      // Should have one more snapshot (the pre-restore backup)
      expect(afterCount).toBe(beforeCount + 1);
    });

    it('throws when session is active', () => {
      const manager = new BackupManager(stateDir, {}, () => true);
      const snapshot = manager.createSnapshot('manual');

      expect(() => manager.restoreSnapshot(snapshot.id)).toThrow(
        'Cannot restore while sessions are active'
      );
    });

    it('allows restore when session is not active', () => {
      const manager = new BackupManager(stateDir, {}, () => false);
      const snapshot = manager.createSnapshot('manual');

      // Modify a file
      fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# Changed');

      // Should not throw
      manager.restoreSnapshot(snapshot.id);
      expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf-8')).toBe('# Agent Identity\nI am a test agent.');
    });

    it('throws on invalid snapshot ID', () => {
      const manager = new BackupManager(stateDir);

      expect(() => manager.restoreSnapshot('../../etc/passwd')).toThrow('Invalid snapshot ID');
      expect(() => manager.restoreSnapshot('bad-id')).toThrow('Invalid snapshot ID');
    });

    it('throws when snapshot does not exist', () => {
      const manager = new BackupManager(stateDir);

      expect(() => manager.restoreSnapshot('2025-01-01T000000Z')).toThrow('Snapshot not found');
    });

    it('throws on tampered manifest (integrity check)', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      // Tamper with the manifest
      const manifestPath = path.join(stateDir, 'backups', snapshot.id, 'manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      manifest.files.push('fake-file.txt'); // Add non-existent file to manifest
      fs.writeFileSync(manifestPath, JSON.stringify(manifest));

      expect(() => manager.restoreSnapshot(snapshot.id)).toThrow('Integrity check failed');
    });

    it('brings back the oldest snapshot although newer ones fill the limit', () => {
      vi.useFakeTimers({ toFake: ['Date'] }); // a snapshot is named by its second
      onTestFinished(() => { vi.useRealTimers(); });
      const many = new BackupManager(stateDir, { maxSnapshots: 20 });
      const oldest = many.createSnapshot('manual').id;
      for (let i = 1; i <= 4; i++) {
        vi.setSystemTime(Date.now() + 60_000);
        fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), `# Newer ${i}`);
        many.createSnapshot('manual');
      }
      vi.setSystemTime(Date.now() + 60_000);
      const manager = new BackupManager(stateDir, { maxSnapshots: 2 });
      manager.restoreSnapshot(oldest);
      expect(fs.readFileSync(path.join(stateDir, 'MEMORY.md'), 'utf-8')).toBe('# Memory\nSome memories here.');
      expect(manager.listSnapshots()).toHaveLength(3); // the two newest and the restored one
    });

    it('a snapshot with a missing file is refused before anything is written', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      // Delete a file from the snapshot
      const snapshotMemory = path.join(stateDir, 'backups', snapshot.id, 'MEMORY.md');
      SafeFsExecutor.safeUnlinkSync(snapshotMemory, { operation: 'tests/unit/backup-manager.test.ts:362' });

      // Update manifest to remove integrity hash so it doesn't fail on that
      const manifestPath = path.join(stateDir, 'backups', snapshot.id, 'manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      delete manifest.integrityHash;
      fs.writeFileSync(manifestPath, JSON.stringify(manifest));

      fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# Changed since');
      expect(() => manager.restoreSnapshot(snapshot.id)).toThrow(/nothing was restored: 1 of \d+ files are missing, the first is MEMORY\.md/);
      expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf-8')).toBe('# Changed since');
      expect(manager.listSnapshots()).toHaveLength(1);
      expect(fs.existsSync(restoreMarkerFile(stateDir))).toBe(false);
    });

    it('restores directory entries (relationships/)', () => {
      const manager = new BackupManager(stateDir);
      const snapshot = manager.createSnapshot('manual');

      // Delete relationships
      SafeFsExecutor.safeRmSync(path.join(stateDir, 'relationships'), { recursive: true, operation: 'tests/unit/backup-manager.test.ts:380' });
      expect(fs.existsSync(path.join(stateDir, 'relationships'))).toBe(false);

      manager.restoreSnapshot(snapshot.id);

      // Relationships should be back
      expect(fs.existsSync(path.join(stateDir, 'relationships', 'alice.json'))).toBe(true);
      expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'relationships', 'alice.json'), 'utf-8'))).toEqual({ name: 'alice' });
    });
  });

  describe('the work of an agent on one machine', () => {
    it('brings projects, promises, tasks and open notices back into an empty home', () => {
      const files = ['initiatives.json', 'state/commitments.json', 'state/evolution/action-queue.json', 'state/attention-items.json'];
      for (const file of files) {
        fs.mkdirSync(path.dirname(path.join(stateDir, file)), { recursive: true });
        fs.writeFileSync(path.join(stateDir, file), JSON.stringify({ from: file }));
      }
      const { id } = new BackupManager(stateDir).createSnapshot('manual');
      const empty = createTempDir();
      try {
        fs.cpSync(path.join(stateDir, 'backups', id), path.join(empty, 'backups', id), { recursive: true });
        new BackupManager(empty).restoreSnapshot(id);
        for (const file of files) expect(JSON.parse(fs.readFileSync(path.join(empty, file), 'utf8'))).toEqual({ from: file });
      } finally { cleanup(empty); }
    });

    it('gives restored promises a new identity, so another machine that had read further asks for all of them', () => {
      const tracker = (dir: string) => new CommitmentTracker({ stateDir: dir, autoStartLoop: false }).getReplicationAdvert();
      fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'state', 'commitments.json'), JSON.stringify({
        version: 2, commitments: [], lastModified: '2030-01-01T00:00:00.000Z', replicationSeq: 480, storeIncarnation: 'before', tiedPagingRepair: 1,
      }));
      expect(tracker(stateDir)).toEqual({ incarnation: 'before', replicationSeq: 480 });
      const { id } = new BackupManager(stateDir).createSnapshot('manual');
      const empty = createTempDir();
      try {
        fs.cpSync(path.join(stateDir, 'backups', id), path.join(empty, 'backups', id), { recursive: true });
        new BackupManager(empty).restoreSnapshot(id);
        const back = tracker(empty);
        expect(back?.replicationSeq).toBe(480);
        expect(back?.incarnation).not.toBe('before');
      } finally { cleanup(empty); }
    });
  });

  describe('validateSnapshotId', () => {
    it('accepts valid snapshot IDs', () => {
      const manager = new BackupManager(stateDir);
      expect(manager.validateSnapshotId('2025-01-15T143022Z')).toBe(true);
      expect(manager.validateSnapshotId('2026-12-31T235959Z')).toBe(true);
      expect(manager.validateSnapshotId('2025-01-15T143022Z-1')).toBe(true);
      expect(manager.validateSnapshotId('2025-01-15T143022Z-42')).toBe(true);
    });

    it('rejects invalid formats', () => {
      const manager = new BackupManager(stateDir);
      expect(manager.validateSnapshotId('')).toBe(false);
      expect(manager.validateSnapshotId('not-a-date')).toBe(false);
      expect(manager.validateSnapshotId('2025-01-15')).toBe(false);
      expect(manager.validateSnapshotId('20250115T143022Z')).toBe(false);
    });

    it('rejects path traversal attempts', () => {
      const manager = new BackupManager(stateDir);
      expect(manager.validateSnapshotId('../../etc')).toBe(false);
      expect(manager.validateSnapshotId('../..')).toBe(false);
    });
  });

  describe('getSnapshotPath', () => {
    it('returns path for valid ID', () => {
      const manager = new BackupManager(stateDir);
      const expected = path.resolve(stateDir, 'backups', '2025-06-15T120000Z');
      expect(manager.getSnapshotPath('2025-06-15T120000Z')).toBe(expected);
    });

    it('throws on invalid ID', () => {
      const manager = new BackupManager(stateDir);
      expect(() => manager.getSnapshotPath('bad-id')).toThrow('Invalid snapshot ID');
    });
  });

  describe('autoSnapshot', () => {
    it('creates a snapshot on first call', () => {
      const manager = new BackupManager(stateDir);
      const result = manager.autoSnapshot();

      expect(result).not.toBeNull();
      expect(result!.trigger).toBe('auto-session');
    });

    it('returns null on second call within 30 minutes', () => {
      const manager = new BackupManager(stateDir);
      const first = manager.autoSnapshot();
      expect(first).not.toBeNull();

      const second = manager.autoSnapshot();
      expect(second).toBeNull();
    });

    it('allows another snapshot after 30+ minutes', () => {
      const manager = new BackupManager(stateDir);

      // First call
      const first = manager.autoSnapshot();
      expect(first).not.toBeNull();

      // Advance time by 31 minutes
      const realDateNow = Date.now;
      vi.spyOn(Date, 'now').mockReturnValue(realDateNow() + 31 * 60 * 1000);

      const second = manager.autoSnapshot();
      expect(second).not.toBeNull();

      vi.restoreAllMocks();
    });

    it('returns null when config.enabled is false', () => {
      const manager = new BackupManager(stateDir, { enabled: false });
      const result = manager.autoSnapshot();
      expect(result).toBeNull();
    });
  });

  describe('pruneSnapshots', () => {
    it('does not prune when under maxSnapshots', () => {
      const manager = new BackupManager(stateDir, { maxSnapshots: 5 });
      manager.createSnapshot('manual');
      manager.createSnapshot('manual');

      const removed = manager.pruneSnapshots();
      expect(removed).toBe(0);
      expect(manager.listSnapshots().length).toBe(2);
    });

    it('prunes oldest snapshots when exceeding maxSnapshots', () => {
      const manager = new BackupManager(stateDir, { maxSnapshots: 2 });

      // Create 4 snapshots (each createSnapshot also calls pruneSnapshots internally)
      // We need unique timestamps, so use Date mock
      const baseTime = new Date('2025-01-01T00:00:00Z').getTime();
      const originalDate = globalThis.Date;

      for (let i = 0; i < 4; i++) {
        // Each snapshot needs a unique timestamp
        const mockDate = new originalDate(baseTime + i * 60000);
        vi.spyOn(globalThis, 'Date').mockImplementation(function(this: Date, ...args: any[]) {
          if (args.length === 0) return mockDate;
          // @ts-ignore
          return new originalDate(...args);
        } as any);
        // Also mock toISOString on the result
        (globalThis.Date as any).now = originalDate.now;
        (globalThis.Date as any).parse = originalDate.parse;
        (globalThis.Date as any).UTC = originalDate.UTC;

        manager.createSnapshot('manual');
        vi.restoreAllMocks();
      }

      // After 4 creates with maxSnapshots=2, should be pruned to 2
      const remaining = manager.listSnapshots();
      expect(remaining.length).toBeLessThanOrEqual(2);
    });

    it('returns count of removed snapshots', () => {
      // Create snapshots manually to avoid auto-pruning
      const manager = new BackupManager(stateDir, { maxSnapshots: 20 });

      // Create 3 snapshots
      manager.createSnapshot('manual');
      manager.createSnapshot('manual');
      manager.createSnapshot('manual');

      // Now create a strict manager and prune
      const strictManager = new BackupManager(stateDir, { maxSnapshots: 1 });
      const removed = strictManager.pruneSnapshots();
      expect(removed).toBe(2);
      expect(strictManager.listSnapshots().length).toBe(1);
    });
  });

  describe('custom config', () => {
    it('unions custom includeFiles with defaults (never replaces)', () => {
      // User-supplied includeFiles are ADDED to the defaults; migrators and
      // user config extend the backup set without risk of stripping
      // identity/memory defaults. Pre-change semantics were replace — that
      // footgun is what this commit closes.
      fs.writeFileSync(path.join(stateDir, 'custom-state.json'), '{"x": 1}');
      const manager = new BackupManager(stateDir, {
        includeFiles: ['custom-state.json'],
      });
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files).toContain('custom-state.json');
      expect(snapshot.files).toContain('AGENT.md');
      expect(snapshot.files).toContain('MEMORY.md');
      expect(snapshot.files).toContain('jobs.json');
    });

    it('missing config.backup does not crash (defaults only)', () => {
      // ctx.config.backup is optional; routes pass it straight through.
      // Constructor must tolerate undefined.
      const manager = new BackupManager(stateDir, undefined);
      const snapshot = manager.createSnapshot('manual');

      expect(snapshot.files).toContain('AGENT.md');
      expect(snapshot.files).toContain('MEMORY.md');
    });

    it('dedupes entries present in both defaults and user config', () => {
      // If a user or migrator re-specifies a default path, it appears once,
      // not twice, in the snapshot.
      const manager = new BackupManager(stateDir, {
        includeFiles: ['AGENT.md', 'MEMORY.md'],
      });
      const snapshot = manager.createSnapshot('manual');

      const agentCount = snapshot.files.filter((f) => f === 'AGENT.md').length;
      const memoryCount = snapshot.files.filter((f) => f === 'MEMORY.md').length;
      expect(agentCount).toBe(1);
      expect(memoryCount).toBe(1);
    });

    it('uses custom maxSnapshots', () => {
      const manager = new BackupManager(stateDir, { maxSnapshots: 1 });
      manager.createSnapshot('manual');
      manager.createSnapshot('manual');

      expect(manager.listSnapshots().length).toBeLessThanOrEqual(1);
    });
  });

  describe('job definitions and their programs', () => {
    const put = (relative: string, content: string | Buffer, mode?: number): void => {
      const file = path.join(stateDir, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      if (mode !== undefined) fs.chmodSync(file, mode);
    };
    const job = (slug: string, execute: Record<string, string>, extra: Record<string, unknown> = {}): void =>
      put(`jobs/schedule/${slug}.json`, JSON.stringify({ slug, origin: 'user', enabled: true, execute, ...extra }));
    let home: string;

    beforeEach(() => {
      // A real layout: the state folder sits in the project folder, and commands start from the project.
      home = stateDir;
      stateDir = path.join(home, '.instar');
      fs.mkdirSync(stateDir);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => { stateDir = home; }); // the outer cleanup removes the whole home

    it('brings back every active job with its program in an empty home', () => {
      job('water-plants', { type: 'script', value: 'bash .instar/scripts/water-plants.sh --all' });
      job('sort-shells', { type: 'agentmd' });
      job('built-in-check', { type: 'script', value: 'built-in-check.mjs' }, { origin: 'instar' });
      put('scripts/water-plants.sh', '#!/bin/sh\necho watered\n', 0o755);
      put('scripts/browser/open-page.sh', 'echo open\n');
      put('jobs/user/sort-shells.md', 'Run `python3 .instar/scripts/sort_shells.py` and report.\n');
      put('scripts/sort_shells.py', 'print("sorted")\n');
      put('jobs/instar/scripts/built-in-check.mjs', 'console.log("ok");\n');
      const snapshot = new BackupManager(stateDir).createSnapshot('manual');
      expect(snapshot.jobFiles).toEqual({ saved: 8, leftOut: {}, jobsWithFileNotSaved: 0 });

      const newState = path.join(home, 'new-home', '.instar');
      fs.mkdirSync(path.join(newState, 'backups'), { recursive: true });
      fs.cpSync(path.join(stateDir, 'backups', snapshot.id), path.join(newState, 'backups', snapshot.id), { recursive: true });
      const renewed = path.join(newState, 'state', 'last-migrated-version.json');
      fs.mkdirSync(path.dirname(renewed));
      fs.writeFileSync(renewed, '{"version":"1.0.0"}');
      new BackupManager(newState).restoreSnapshot(snapshot.id);

      expect(fs.existsSync(renewed)).toBe(false); // the next start renews what is built in
      for (const relative of ['jobs/schedule/water-plants.json', 'jobs/schedule/sort-shells.json', 'jobs/schedule/built-in-check.json',
        'jobs/user/sort-shells.md', 'jobs/instar/scripts/built-in-check.mjs', 'scripts/sort_shells.py', 'scripts/browser/open-page.sh']) {
        expect(fs.readFileSync(path.join(newState, relative), 'utf-8'), relative).toBe(fs.readFileSync(path.join(stateDir, relative), 'utf-8'));
      }
      expect(fs.statSync(path.join(newState, 'scripts/water-plants.sh')).mode & 0o100).toBe(0o100);
    });

    it('counts the active jobs whose program the snapshot does not hold', () => {
      // Beside the agent's folder, so it belongs to somebody else and is never taken along.
      const elsewhere = createTempDir();
      onTestFinished(() => cleanup(elsewhere));
      const boats = path.join(elsewhere, 'count-boats.py');
      fs.writeFileSync(boats, 'print(3)\n');
      job('count-boats', { type: 'script', value: `python3 ${boats}` });
      job('count-boats-off', { type: 'script', value: `python3 ${boats}` }, { enabled: false });
      put('scripts/feed-ducks.sh', 'echo fed\n');
      put('jobs.json', JSON.stringify([
        { slug: 'feed-ducks', enabled: true, execute: { type: 'script', value: '.instar/scripts/feed-ducks.sh' } },
        { slug: 'old-boats', enabled: true, execute: { type: 'prompt', value: `Run ${boats} then rest.` } },
      ]));
      const manager = new BackupManager(stateDir);
      manager.createSnapshot('manual');

      expect(manager.listSnapshots()[0].jobFiles).toEqual({ saved: 3, leftOut: {}, jobsWithFileNotSaved: 2 });
      expect(manager.listSnapshots()[0].besideFiles).toBeUndefined();
    });

    describe('a program outside the saved folders, and a new folder', () => {
      const beside = (relative: string, content: string, mode = 0o644): string => {
        const file = path.join(home, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
        fs.chmodSync(file, mode);
        return file;
      };
      /** An empty home with nothing but the snapshot. */
      const emptyHome = (id: string): string => {
        const next = createTempDir();
        onTestFinished(() => cleanup(next));
        fs.mkdirSync(path.join(next, '.instar', 'backups'), { recursive: true });
        fs.cpSync(path.join(stateDir, 'backups', id), path.join(next, '.instar', 'backups', id), { recursive: true });
        return next;
      };
      const manifestOf = (next: string, id: string): string => path.join(next, '.instar', 'backups', id, 'manifest.json');
      const warned = (): string => vi.mocked(console.warn).mock.calls.flat().join(' ');

      it('a job whose program lies in .claude/scripts and names its own folder runs in the new home', () => {
        const program = beside('.claude/scripts/fill-pond.sh', `#!/bin/sh\necho filled > "${home}/pond.txt"\n`, 0o755);
        job('fill-pond', { type: 'script', value: program });
        const snapshot = new BackupManager(stateDir).createSnapshot('manual');
        expect(snapshot.jobFiles?.jobsWithFileNotSaved).toBe(0);
        expect(snapshot.besideFiles).toEqual(['.claude/scripts/fill-pond.sh']);
        expect(snapshot.files.filter((file) => file.includes('fill-pond.sh'))).toEqual([]); // an older version would put it into the state folder

        const next = emptyHome(snapshot.id);
        new BackupManager(path.join(next, '.instar')).restoreSnapshot(snapshot.id);
        const back = JSON.parse(fs.readFileSync(path.join(next, '.instar/jobs/schedule/fill-pond.json'), 'utf-8')) as { execute: { value: string } };
        expect(back.execute.value).toBe(path.join(next, '.claude/scripts/fill-pond.sh'));
        execFileSync(back.execute.value);
        expect(fs.readFileSync(path.join(next, 'pond.txt'), 'utf-8')).toBe('filled\n');
        expect(fs.existsSync(path.join(home, 'pond.txt'))).toBe(false);
      });

      it('an impossible name in the words of a job costs nothing but itself', () => {
        beside('notes.txt', 'made up\n');
        beside('tools/rake.sh', 'echo raked\n');
        put('jobs/user/rake.md', `Run tools/rake.sh, not notes.txt/y.py and not ${'r'.repeat(300)}.js\n`);
        job('rake', { type: 'agentmd' });
        const snapshot = new BackupManager(stateDir).createSnapshot('manual');
        expect(snapshot.besideFiles).toEqual(['tools/rake.sh']);
        expect(Object.keys(snapshot.jobFiles?.leftOut ?? {})).toEqual(['unreadable']);
      });

      it('a read-only program gets the new folder and stays read-only', () => {
        put('scripts/calm.sh', `echo ${home}\n`, 0o555);
        job('calm', { type: 'script', value: beside('tools/calm.sh', `echo ${home}\n`, 0o555) });
        const { id } = new BackupManager(stateDir).createSnapshot('manual');
        const next = emptyHome(id);
        new BackupManager(path.join(next, '.instar')).restoreSnapshot(id);
        for (const relative of ['.instar/scripts/calm.sh', 'tools/calm.sh']) {
          expect(fs.readFileSync(path.join(next, relative), 'utf-8'), relative).toBe(`echo ${next}\n`);
          expect(fs.statSync(path.join(next, relative)).mode & 0o777, relative).toBe(0o555);
        }
      });

      it('turns the old folder only as a whole name, and leaves other files and bytes alone', () => {
        put('scripts/look.sh', `A=${home}\nB=${home}/x\nC=${home}-old/x\nD=${home}2\nE=/mnt${home}/x\nF="${home}".\n`);
        put('scripts/odd.bin', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(home)]));
        put('MEMORY.md', `I lived in ${home}.\n`);
        const snapshot = new BackupManager(stateDir).createSnapshot('manual');
        const next = emptyHome(snapshot.id);
        new BackupManager(path.join(next, '.instar')).restoreSnapshot(snapshot.id);
        const read = (relative: string): Buffer => fs.readFileSync(path.join(next, '.instar', relative));
        expect(read('scripts/look.sh').toString()).toBe(`A=${next}\nB=${next}/x\nC=${home}-old/x\nD=${home}2\nE=/mnt${home}/x\nF="${next}".\n`);
        expect(read('scripts/odd.bin').equals(fs.readFileSync(path.join(stateDir, 'scripts/odd.bin')))).toBe(true);
        expect(read('MEMORY.md').toString()).toBe(`I lived in ${home}.\n`);
      });

      it('in the same folder every byte comes back, and a program that lies there is not written over', () => {
        const program = beside('tools/weigh.py', `print("${home}")\n`);
        job('weigh', { type: 'script', value: `python3 ${program}` });
        const manager = new BackupManager(stateDir);
        const { id } = manager.createSnapshot('manual');
        const before = fs.readFileSync(path.join(stateDir, 'jobs/schedule/weigh.json'));
        fs.writeFileSync(program, 'print("newer")\n');
        manager.restoreSnapshot(id);
        expect(fs.readFileSync(path.join(stateDir, 'jobs/schedule/weigh.json')).equals(before)).toBe(true);
        expect(fs.readFileSync(program, 'utf-8')).toBe('print("newer")\n');
        expect(warned()).toContain('Kept the job program that lies here already: tools/weigh.py');
      });

      it('an older snapshot without the folder comes back as before, and one line says what that means', () => {
        put('scripts/look.sh', `A=${home}\n`);
        const { id } = new BackupManager(stateDir).createSnapshot('manual');
        const next = emptyHome(id);
        const manifest = JSON.parse(fs.readFileSync(manifestOf(next, id), 'utf-8')) as Record<string, unknown>;
        delete manifest.agentHome;
        fs.writeFileSync(manifestOf(next, id), JSON.stringify(manifest));
        new BackupManager(path.join(next, '.instar')).restoreSnapshot(id);
        expect(fs.readFileSync(path.join(next, '.instar/scripts/look.sh'), 'utf-8')).toBe(`A=${home}\n`);
        expect(warned()).toContain('does not say which folder it was made in');
      });

      it('saves nothing through a link, no key and nothing blocked', () => {
        const elsewhere = createTempDir();
        onTestFinished(() => cleanup(elsewhere));
        fs.writeFileSync(path.join(elsewhere, 'far.sh'), 'echo far\n');
        fs.symlinkSync(elsewhere, path.join(home, 'linked'));
        beside('tools/post.sh', `KEY=${['AKIA', 'MADEUPMADEUP2345'].join('')}\n`);
        beside('.instar/secrets/open.sh', 'echo closed\n');
        ['linked/far.sh', 'tools/post.sh', '.instar/secrets/open.sh'].forEach((value, n) => job(`job-${n}`, { type: 'script', value }));
        const snapshot = new BackupManager(stateDir).createSnapshot('manual');
        expect(snapshot.besideFiles).toBeUndefined();
        expect(snapshot.jobFiles).toEqual({ saved: 3, leftOut: { link: 1, 'credential-inside': 1, blocked: 1 }, jobsWithFileNotSaved: 3 });
      });

      it('writes nothing outside the folder: neither by the name in the list nor through a link', () => {
        job('stack', { type: 'script', value: beside('tools/stack.sh', 'echo stack\n') });
        const { id } = new BackupManager(stateDir).createSnapshot('manual');
        const next = emptyHome(id);
        const outside = createTempDir();
        onTestFinished(() => cleanup(outside));
        fs.symlinkSync(outside, path.join(next, 'tools'));
        const manifest = JSON.parse(fs.readFileSync(manifestOf(next, id), 'utf-8')) as { besideFiles: string[] };
        manifest.besideFiles.push('../stray.sh');
        fs.writeFileSync(manifestOf(next, id), JSON.stringify(manifest));
        fs.writeFileSync(path.join(next, '.instar/backups', id, 'stray.sh'), 'echo stray\n');
        new BackupManager(path.join(next, '.instar')).restoreSnapshot(id);
        expect(fs.readdirSync(outside)).toEqual([]);
        expect(fs.existsSync(path.join(path.dirname(next), 'stray.sh'))).toBe(false);
        expect(warned()).toContain('not in the agent\'s folder: tools/stack.sh');
      });
    });

    it('leaves out and counts key files, credentials, copies and large files, but never judges a name', () => {
      // Built from two parts, so this file itself holds nothing that looks like a key.
      const madeUpKey = ['AKIA', 'MADEUPMADEUP2345'].join('');
      put('scripts/secret-get.mjs', 'console.log("an ordinary program");\n');
      put('scripts/token-count.py', 'token = read_token_from_store()\n');
      put('scripts/post-note.sh', `KEY=${madeUpKey}\n`);
      put('scripts/.env.local', 'A=1\n');
      put('scripts/site.pem', 'x\n');
      put('scripts/run.sh.bak-1', 'x\n');
      put('scripts/__pycache__/a.pyc', 'x');
      put('scripts/run.log', 'x\n');
      put('scripts/film.bin', Buffer.alloc(1_000_001));
      put('scripts/seen.db', 'x');
      put('notes.txt', 'x\n');
      fs.symlinkSync(path.join(stateDir, 'notes.txt'), path.join(stateDir, 'scripts', 'linked.sh'));
      const snapshot = new BackupManager(stateDir).createSnapshot('manual');

      expect(snapshot.files.filter((file) => file.startsWith('scripts')).sort()).toEqual(['scripts/secret-get.mjs', 'scripts/token-count.py']);
      expect(snapshot.jobFiles).toEqual({
        saved: 2,
        leftOut: { 'credential-inside': 1, 'key-file': 2, 'cache-copy-or-log': 3, 'over-1-mb': 1, blocked: 1, link: 1 },
        jobsWithFileNotSaved: 0,
      });
      const log = vi.mocked(console.warn).mock.calls.flat().join(' ');
      expect(log).toContain('scripts/post-note.sh');
      expect(log).not.toContain(madeUpKey);
    });

    it('keeps both folders out and says so when they hold more than 20 MB', () => {
      job('water-plants', { type: 'script', value: '.instar/scripts/water-plants.sh' });
      put('scripts/water-plants.sh', 'echo watered\n');
      for (let i = 0; i < 21; i++) put(`scripts/part-${i}.txt`, Buffer.alloc(990_000, 'a'));
      const snapshot = new BackupManager(stateDir).createSnapshot('manual');

      expect(snapshot.files.filter((file) => /^(?:jobs|scripts)\//.test(file))).toEqual([]);
      expect(snapshot.jobFiles).toEqual({ saved: 0, leftOut: { 'folders-over-20-mb': 23 }, jobsWithFileNotSaved: 1 });
      expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).toContain('more than 20 MB');
    });

    it('still restores a snapshot made before the two folders were saved', () => {
      put('AGENT.md', '# First');
      put('scripts/feed-ducks.sh', 'echo fed\n');
      const id = '2026-01-02T030405Z';
      put(`backups/${id}/AGENT.md`, '# Older');
      put('state/last-migrated-version.json', '{"version":"1.0.0"}');
      put(`backups/${id}/manifest.json`, JSON.stringify({ id, createdAt: '2026-01-02T03:04:05.000Z', trigger: 'manual', files: ['AGENT.md'], totalBytes: 7 }));
      new BackupManager(stateDir).restoreSnapshot(id);

      expect(fs.readFileSync(path.join(stateDir, 'AGENT.md'), 'utf-8')).toBe('# Older');
      expect(fs.readFileSync(path.join(stateDir, 'scripts/feed-ducks.sh'), 'utf-8')).toBe('echo fed\n');
      expect(fs.existsSync(path.join(stateDir, 'state/last-migrated-version.json'))).toBe(true);
    });
  });

  describe('empty state', () => {
    it('produces snapshot with no files when state dir is empty', () => {
      const emptyDir = createTempDir();
      try {
        const manager = new BackupManager(emptyDir);
        const snapshot = manager.createSnapshot('manual');

        expect(snapshot.files).toEqual([]);
        expect(snapshot.totalBytes).toBe(0);
        expect(snapshot.integrityHash).toBeDefined();
      } finally {
        cleanup(emptyDir);
      }
    });
  });

  describe('integrity hash', () => {
    it('produces consistent hash for same files and bytes', () => {
      const manager = new BackupManager(stateDir);
      const snap1 = manager.createSnapshot('manual');
      const snap2 = manager.createSnapshot('manual');

      // Same files should produce same hash (assuming file contents haven't changed)
      expect(snap1.integrityHash).toBe(snap2.integrityHash);
    });

    it('produces different hash when files change', () => {
      const manager = new BackupManager(stateDir);
      const snap1 = manager.createSnapshot('manual');

      // Modify a file
      fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# Agent Identity\nI am a MODIFIED test agent with more content.');
      const snap2 = manager.createSnapshot('manual');

      // Different content = different bytes = different hash
      expect(snap1.integrityHash).not.toBe(snap2.integrityHash);
    });
  });
});
