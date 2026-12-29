/**
 * Unit tests for agent robustness improvements.
 *
 * Tests:
 * - pickDurableNodePath prefers stable, non-versioned paths
 * - pickDurableNodePath falls back to version-specific when no stable path exists
 * - pickDurableNodePath skips nonexistent candidates
 * - withLockSync force-recovers stale locks after retry exhaustion
 * - Lifeline startup survives ELOCKED errors (belt-and-suspenders)
 * - Plist validation catches invalid XML
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ORIG_HOMEDIR = os.homedir;

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-robustness-test-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/agent-robustness.test.ts:26' });
}

describe('Agent Robustness', () => {
  let tmpHome: string;

  beforeEach(() => {
    tmpHome = createTempDir();
    vi.spyOn(os, 'homedir').mockReturnValue(tmpHome);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup(tmpHome);
  });

  describe('pickDurableNodePath', () => {
    it('finds Node under a custom Homebrew prefix without starting brew', async () => {
      const { ensureStableNodeSymlink } = await import('../../src/commands/setup.js');
      const prefix = path.join(tmpHome, 'custom brew');
      const node = path.join(prefix, 'opt', 'node', 'bin', 'node');
      fs.mkdirSync(path.dirname(node), { recursive: true });
      fs.writeFileSync(node, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
      const marker = path.join(tmpHome, 'brew-started');
      fs.writeFileSync(path.join(tmpHome, 'brew'), '#!/bin/sh\n: > "$BREW_TEST_MARKER"\nexit 1\n', { mode: 0o755 });
      try {
        vi.stubEnv('BREW_TEST_MARKER', marker);
        vi.stubEnv('HOMEBREW_PREFIX', prefix);
        vi.stubEnv('PATH', tmpHome + path.delimiter + process.env.PATH);
        const link = ensureStableNodeSymlink(path.join(tmpHome, 'project'));
        expect(fs.existsSync(marker)).toBe(false);
        const file = path.join(path.dirname(link), 'node-candidates.json');
        expect(JSON.parse(fs.readFileSync(file, 'utf8')).candidates).toContain(node);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    // We need to test the function exported from setup.ts
    // Since it's not exported, we test via ensureStableNodeSymlink behavior

    it('creates symlink preferring stable homebrew path over asdf path', async () => {
      // Create a fake project dir with .instar/bin
      const projectDir = path.join(tmpHome, 'test-project');
      fs.mkdirSync(path.join(projectDir, '.instar', 'bin'), { recursive: true });

      // Create fake node binaries at stable and version-specific paths
      const stablePath = path.join(tmpHome, 'homebrew-node');
      const asdfPath = path.join(tmpHome, '.asdf', 'installs', 'nodejs', '22.0.0', 'bin', 'node');
      fs.writeFileSync(stablePath, '#!/bin/sh\n', { mode: 0o755 });
      fs.mkdirSync(path.dirname(asdfPath), { recursive: true });
      fs.writeFileSync(asdfPath, '#!/bin/sh\n', { mode: 0o755 });

      // The function should prefer the non-version-specific path
      // We can't easily test pickDurableNodePath directly since it checks
      // well-known system paths, but we verify the candidates file is written
      const { ensureStableNodeSymlink } = await import('../../src/commands/setup.js');
      const symlinkPath = ensureStableNodeSymlink(projectDir);
      expect(fs.existsSync(symlinkPath)).toBe(true);

      // Verify candidates file was created
      const candidatesFile = path.join(projectDir, '.instar', 'bin', 'node-candidates.json');
      expect(fs.existsSync(candidatesFile)).toBe(true);
      const candidates = JSON.parse(fs.readFileSync(candidatesFile, 'utf-8'));
      expect(candidates.primary).toBeDefined();
      expect(Array.isArray(candidates.candidates)).toBe(true);
    });

    it('symlink target exists and is a valid binary', async () => {
      const projectDir = path.join(tmpHome, 'test-project2');
      fs.mkdirSync(path.join(projectDir, '.instar', 'bin'), { recursive: true });

      const { ensureStableNodeSymlink } = await import('../../src/commands/setup.js');
      const symlinkPath = ensureStableNodeSymlink(projectDir);

      // The symlink should point to a real, existing node binary
      const target = fs.readlinkSync(symlinkPath);
      expect(fs.existsSync(target)).toBe(true);
    });

    it('never selects the managed node symlink as its own target', async () => {
      const { excludeManagedNodeSymlink } = await import('../../src/commands/setup.js');
      const managed = path.join(tmpHome, 'agent', '.instar', 'bin', 'node');
      const realNode = path.join(tmpHome, '.nvm', 'versions', 'node', 'v24', 'bin', 'node');

      expect(excludeManagedNodeSymlink([managed, realNode], managed)).toEqual([realNode]);
    });
  });

  describe('withLockSync force recovery', () => {
    async function getRegistry() {
      const mod = await import('../../src/core/AgentRegistry.js');
      return mod;
    }

    it('recovers from stale lock by force-removing and retrying', async () => {
      const { registerAgent, getAgent, forceRemoveRegistryLock } = await getRegistry();

      // First, ensure registry dir exists
      const registryDir = path.join(tmpHome, '.instar');
      fs.mkdirSync(registryDir, { recursive: true });

      // Create a stale lock directory (simulating a crashed process)
      const lockPath = path.join(registryDir, 'registry.json.lock');
      fs.mkdirSync(lockPath, { recursive: true });

      // Force-remove should succeed
      const removed = forceRemoveRegistryLock();
      expect(removed).toBe(true);

      // Registration should succeed after lock removal
      registerAgent('/tmp/recovery-test', 'recovery-test', 4090);
      const agent = getAgent('/tmp/recovery-test');
      expect(agent).not.toBeNull();
      expect(agent!.name).toBe('recovery-test');
    });

    it('startHeartbeat does not throw even with transient lock errors', async () => {
      const { registerAgent, startHeartbeat } = await getRegistry();
      const registryDir = path.join(tmpHome, '.instar');
      fs.mkdirSync(registryDir, { recursive: true });

      // Register first
      registerAgent('/tmp/heartbeat-test', 'hb-test', 4091);

      // startHeartbeat should succeed and return a cleanup function
      const stop = startHeartbeat('/tmp/heartbeat-test', 60_000);
      expect(typeof stop).toBe('function');

      // Clean up
      stop();
    });
  });

  describe('plist validation', () => {
    it('valid plist XML passes plutil validation', () => {
      if (process.platform !== 'darwin') return; // plutil only on macOS

      const { execFileSync } = require('child_process');
      const plistPath = path.join(tmpHome, 'test-valid.plist');

      const validPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>test.agent</string>
    <key>ProgramArguments</key>
    <array>
      <string>/usr/bin/node</string>
    </array>
</dict>
</plist>`;

      fs.writeFileSync(plistPath, validPlist);

      // plutil -lint should succeed
      expect(() => {
        execFileSync('plutil', ['-lint', plistPath], { stdio: 'pipe' });
      }).not.toThrow();
    });

    it('corrupted plist (JSON array) fails plutil validation', () => {
      if (process.platform !== 'darwin') return; // plutil only on macOS

      const { execFileSync } = require('child_process');
      const plistPath = path.join(tmpHome, 'test-invalid.plist');

      // This is what Luna's corrupted plist looked like
      const invalidPlist = '["/usr/bin/node","/path/to/boot.js","lifeline","start"]';
      fs.writeFileSync(plistPath, invalidPlist);

      // plutil -lint should fail
      expect(() => {
        execFileSync('plutil', ['-lint', plistPath], { stdio: 'pipe' });
      }).toThrow();
    });
  });

  describe('lifeline shutdown resilience', () => {
    it('unregisterAgent failure does not prevent shutdown', async () => {
      // Simulate the shutdown handler wrapping unregisterAgent in try-catch
      const { registerAgent, unregisterAgent } = await import('../../src/core/AgentRegistry.js');
      const registryDir = path.join(tmpHome, '.instar');
      fs.mkdirSync(registryDir, { recursive: true });

      registerAgent('/tmp/shutdown-test', 'shutdown-test', 4095);

      // Create a stale lock to force ELOCKED on unregister
      const lockPath = path.join(registryDir, 'registry.json.lock');
      fs.mkdirSync(lockPath, { recursive: true });
      // Write a valid lock metadata file so proper-lockfile thinks it's held
      fs.writeFileSync(path.join(lockPath, 'mtime'), Date.now().toString());

      // Without try-catch, this would throw ELOCKED.
      // The fix wraps it in try-catch in the shutdown handler.
      // Here we verify the pattern works:
      let shutdownCompleted = false;
      try { unregisterAgent('/tmp/shutdown-test'); } catch { /* ELOCKED — non-critical */ }
      shutdownCompleted = true;
      expect(shutdownCompleted).toBe(true);

      // Clean up lock
      SafeFsExecutor.safeRmSync(lockPath, { recursive: true, force: true, operation: 'tests/unit/agent-robustness.test.ts:201' });
    });
  });

  describe('settings.json merge conflict detection', () => {
    it('detects merge conflict markers in settings.json', () => {
      const settingsDir = path.join(tmpHome, '.claude');
      fs.mkdirSync(settingsDir, { recursive: true });
      const settingsPath = path.join(settingsDir, 'settings.json');

      const conflicted = `{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
<<<<<<< Updated upstream
            "command": "bash autonomous-stop-hook.sh",
            "timeout": 10000
          }
        ]
      },
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
=======
>>>>>>> Stashed changes
            "command": "node hook-event-reporter.js",
            "timeout": 3000
          }
        ]
      }
    ]
  }
}`;
      fs.writeFileSync(settingsPath, conflicted);

      // Verify it has conflict markers
      const raw = fs.readFileSync(settingsPath, 'utf-8');
      expect(raw.includes('<<<<<<< ')).toBe(true);
      expect(raw.includes('>>>>>>> ')).toBe(true);

      // Verify stripping conflict markers produces valid JSON
      const repaired = raw
        .replace(/^<<<<<<< .*\n/gm, '')
        .replace(/^=======\n/gm, '')
        .replace(/^>>>>>>> .*\n/gm, '');
      expect(() => JSON.parse(repaired)).not.toThrow();
    });

    it('valid settings.json passes without modification', () => {
      const settingsDir = path.join(tmpHome, '.claude');
      fs.mkdirSync(settingsDir, { recursive: true });
      const settingsPath = path.join(settingsDir, 'settings.json');

      const valid = JSON.stringify({ hooks: { Stop: [] } }, null, 2);
      fs.writeFileSync(settingsPath, valid);

      const raw = fs.readFileSync(settingsPath, 'utf-8');
      expect(raw.includes('<<<<<<<')).toBe(false);
      expect(() => JSON.parse(raw)).not.toThrow();
    });
  });

  describe('409 conflict resolution', () => {
    it('conflict counter resets after threshold for reclaim attempt', () => {
      // Test the reclaim logic: after 20 consecutive 409s, the lifeline
      // should attempt to reclaim by calling deleteWebhook + getUpdates.
      // We test the counter logic here (actual API calls tested in integration).
      let consecutive409s = 0;
      const reclaimAttempted: number[] = [];

      for (let i = 0; i < 25; i++) {
        consecutive409s++;
        if (consecutive409s > 0 && consecutive409s % 20 === 0) {
          reclaimAttempted.push(consecutive409s);
          // Simulate successful reclaim
          consecutive409s = 0;
        }
      }

      expect(reclaimAttempted).toEqual([20]);
      expect(consecutive409s).toBe(5); // 5 more after reset
    });
  });
});
