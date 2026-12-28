/**
 * Unit tests for AgentRegistry — unified agent tracking and port allocation.
 *
 * Tests:
 * - Load/save roundtrip
 * - Empty registry on fresh start
 * - Register and retrieve agent
 * - Register updates existing agent by path
 * - Port conflict detection
 * - Unregister agent by path
 * - Stale entry detection (dead PID)
 * - Port allocation from range
 * - Port allocation reuses existing
 * - Port allocation exhaustion
 * - Agent name validation
 * - Heartbeat updates timestamp
 * - List agents with type filter
 * - List agents with status filter
 * - Migration from port-registry.json
 * - Backward compat: registerPort/unregisterPort
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// We need to mock the home directory to isolate tests
const ORIG_HOMEDIR = os.homedir;

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-registry-test-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/agent-registry.test.ts:37' });
}

describe('AgentRegistry', () => {
  let tmpHome: string;
  let registryPath: string;

  beforeEach(() => {
    tmpHome = createTempDir();
    registryPath = path.join(tmpHome, '.instar', 'registry.json');

    // Mock os.homedir to point to our temp dir
    vi.spyOn(os, 'homedir').mockReturnValue(tmpHome);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup(tmpHome);
  });

  // Dynamic import to pick up the mocked homedir
  async function getRegistry() {
    // Clear module cache to pick up new homedir
    const mod = await import('../../src/core/AgentRegistry.js');
    return mod;
  }

  describe('load and save', () => {
    it('returns empty registry on fresh start', async () => {
      const { loadRegistry } = await getRegistry();
      const reg = loadRegistry();
      expect(reg.version).toBe(1);
      expect(reg.entries).toEqual([]);
    });

    it('save and load roundtrip', async () => {
      const { loadRegistry, saveRegistry } = await getRegistry();
      const reg = {
        version: 1 as const,
        entries: [{
          name: 'test-agent',
          type: 'project-bound' as const,
          path: '/tmp/test-project',
          port: 4040,
          pid: 12345,
          status: 'running' as const,
          createdAt: '2026-01-01T00:00:00.000Z',
          lastHeartbeat: '2026-01-01T00:00:00.000Z',
        }],
      };
      saveRegistry(reg);
      const loaded = loadRegistry();
      expect(loaded).toEqual(reg);
    });
  });

  describe('agent registration', () => {
    it('registers a new agent', async () => {
      const { registerAgent, getAgent } = await getRegistry();
      registerAgent('/tmp/my-project', 'my-project', 4040);
      const agent = getAgent('/tmp/my-project');
      expect(agent).not.toBeNull();
      expect(agent!.name).toBe('my-project');
      expect(agent!.port).toBe(4040);
      expect(agent!.status).toBe('running');
      expect(agent!.type).toBe('project-bound');
    });

    it('updates existing agent by path', async () => {
      const { registerAgent, getAgent } = await getRegistry();
      registerAgent('/tmp/my-project', 'my-project', 4040, 'project-bound', 100);
      registerAgent('/tmp/my-project', 'renamed-project', 4041, 'project-bound', 200);
      const agent = getAgent('/tmp/my-project');
      expect(agent!.name).toBe('renamed-project');
      expect(agent!.port).toBe(4041);
      expect(agent!.pid).toBe(200);
    });

    it('registers standalone agent', async () => {
      const { registerAgent, getAgent } = await getRegistry();
      registerAgent('/home/.instar/agents/my-agent', 'my-agent', 4045, 'standalone');
      const agent = getAgent('/home/.instar/agents/my-agent');
      expect(agent!.type).toBe('standalone');
    });

    it('detects port conflicts with running agents', async () => {
      const { registerAgent } = await getRegistry();
      // Use process.pid (alive) so entry stays 'running' through cleanStaleEntries
      registerAgent('/tmp/project-a', 'project-a', 4040, 'project-bound', process.pid);
      expect(() => {
        registerAgent('/tmp/project-b', 'project-b', 4040);
      }).toThrow(/Port 4040 is already in use/);
    });

    it('stale entries do not block port reuse', async () => {
      const { registerAgent, getAgent } = await getRegistry();
      // Register with a dead PID — will be marked stale on next registerAgent call
      registerAgent('/tmp/project-a', 'project-a', 4040, 'project-bound', 999999);
      // Another agent on the same port should succeed because project-a is stale
      registerAgent('/tmp/project-b', 'project-b', 4040);
      const agent = getAgent('/tmp/project-b');
      expect(agent).not.toBeNull();
      expect(agent!.port).toBe(4040);
      expect(agent!.status).toBe('running');
    });

    it('same path can reuse same port', async () => {
      const { registerAgent, getAgent } = await getRegistry();
      registerAgent('/tmp/my-project', 'my-project', 4040, 'project-bound', 100);
      registerAgent('/tmp/my-project', 'my-project', 4040, 'project-bound', 200);
      const agent = getAgent('/tmp/my-project');
      expect(agent!.pid).toBe(200);
    });
  });

  describe('unregister', () => {
    it('removes agent by path', async () => {
      const { registerAgent, unregisterAgent, getAgent } = await getRegistry();
      registerAgent('/tmp/my-project', 'my-project', 4040, 'project-bound', process.pid);
      unregisterAgent('/tmp/my-project');
      const agent = getAgent('/tmp/my-project');
      expect(agent).toBeNull();
    });

    it('unregister non-existent path is a no-op', async () => {
      const { unregisterAgent, loadRegistry } = await getRegistry();
      unregisterAgent('/tmp/nonexistent');
      const reg = loadRegistry();
      expect(reg.entries).toHaveLength(0);
    });
  });

  describe('stale entry detection and pruning', () => {
    it('marks dead PID entries as stale', async () => {
      const { loadRegistry, saveRegistry, cleanStaleEntries } = await getRegistry();
      const reg = {
        version: 1 as const,
        entries: [{
          name: 'dead-agent',
          type: 'project-bound' as const,
          path: '/home/user/real-project', // Non-ephemeral path
          port: 4040,
          pid: 999999,
          status: 'running' as const,
          createdAt: new Date().toISOString(),
          lastHeartbeat: new Date().toISOString(), // Recent — won't be expired
        }],
      };
      saveRegistry(reg);
      const cleaned = cleanStaleEntries(loadRegistry());
      // Entry marked stale but kept (recent heartbeat, non-ephemeral path)
      expect(cleaned.entries).toHaveLength(1);
      expect(cleaned.entries[0].status).toBe('stale');
    });

    it('prunes stale entries from ephemeral paths', async () => {
      const { loadRegistry, saveRegistry, cleanStaleEntries } = await getRegistry();
      const reg = {
        version: 1 as const,
        entries: [{
          name: 'test-agent',
          type: 'project-bound' as const,
          path: '/tmp/instar-test-abc123',
          port: 4040,
          pid: 999999,
          status: 'running' as const,
          createdAt: '2026-01-01T00:00:00.000Z',
          lastHeartbeat: new Date().toISOString(),
        }, {
          name: 'var-folders-agent',
          type: 'project-bound' as const,
          path: '/var/folders/xx/yyyy/T/instar-test',
          port: 4041,
          pid: 999998,
          status: 'running' as const,
          createdAt: '2026-01-01T00:00:00.000Z',
          lastHeartbeat: new Date().toISOString(),
        }],
      };
      saveRegistry(reg);
      const cleaned = cleanStaleEntries(loadRegistry());
      // Both ephemeral entries should be removed entirely
      expect(cleaned.entries).toHaveLength(0);
    });

    it('prunes stale entries older than 1 hour', async () => {
      const { loadRegistry, saveRegistry, cleanStaleEntries } = await getRegistry();
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      const reg = {
        version: 1 as const,
        entries: [{
          name: 'expired-agent',
          type: 'project-bound' as const,
          path: '/home/user/old-project', // Non-ephemeral
          port: 4040,
          pid: 999999,
          status: 'running' as const,
          createdAt: twoHoursAgo,
          lastHeartbeat: twoHoursAgo, // 2 hours stale
        }],
      };
      saveRegistry(reg);
      const cleaned = cleanStaleEntries(loadRegistry());
      // Dead PID + stale for >1 hour = removed
      expect(cleaned.entries).toHaveLength(0);
    });

    it('keeps recently-stale entries from non-ephemeral paths', async () => {
      const { loadRegistry, saveRegistry, cleanStaleEntries } = await getRegistry();
      const reg = {
        version: 1 as const,
        entries: [{
          name: 'recently-dead',
          type: 'project-bound' as const,
          path: '/home/user/my-project', // Non-ephemeral
          port: 4040,
          pid: 999999,
          status: 'running' as const,
          createdAt: new Date().toISOString(),
          lastHeartbeat: new Date().toISOString(), // Just now
        }],
      };
      saveRegistry(reg);
      const cleaned = cleanStaleEntries(loadRegistry());
      // Kept — stale but recent heartbeat, non-ephemeral path
      expect(cleaned.entries).toHaveLength(1);
      expect(cleaned.entries[0].status).toBe('stale');
    });
  });

  describe('port allocation', () => {
    // Use high port range (15000+) to avoid conflicts with macOS services
    // (e.g. ControlCenter binds port 5000, AirPlay binds 7000)
    it.each(['127.0.0.1', '0.0.0.0'])('skips a listener on %s invisible to the process lookup on every allocation path', async host => {
      const registry = await getRegistry();
      const listener = net.createServer();
      await new Promise<void>((ok, fail) => listener.once('error', fail).listen(0, host, ok));
      const port = (listener.address() as net.AddressInfo).port;
      const original = process.env.PATH;
      try {
        process.env.PATH = tmpHome;
        expect(() => registry.allocatePort(tmpHome, port, port)).toThrow(/No free ports/);
        expect(() => registry.allocatePortByName('example', port, port)).toThrow(/No free ports/);
        expect(() => registry.findFreePortFallback(port, port)).toThrow(/No free ports/);
      } finally {
        if (original === undefined) delete process.env.PATH;
        else process.env.PATH = original;
        await new Promise<void>(ok => listener.close(() => ok()));
      }
    });

    it('still checks the socket when the listener lookup fails', async () => {
      const registry = await getRegistry();
      const listener = net.createServer(client => client.destroy());
      await new Promise<void>((ok, fail) => listener.once('error', fail).listen(0, '127.0.0.1', ok));
      const port = (listener.address() as net.AddressInfo).port;
      const original = process.env.PATH;
      try {
        fs.writeFileSync(path.join(tmpHome, 'lsof'), '#!/bin/sh\nexit 2\n', { mode: 0o700 });
        process.env.PATH = tmpHome;
        expect(() => registry.allocatePort(tmpHome, port, port)).toThrow(/No free ports/);
        await new Promise<void>(ok => setImmediate(ok));
        await new Promise<void>(ok => listener.close(() => ok()));
        expect(registry.allocatePort(tmpHome, port, port)).toBe(port);
      } finally {
        if (listener.listening) listener.close();
        if (original === undefined) delete process.env.PATH;
        else process.env.PATH = original;
      }
    });

    const otherAddress = Object.values(os.networkInterfaces()).flat()
      .find(row => row?.family === 'IPv4' && !row.internal)?.address;
    it.skipIf(!otherAddress)(
      'keeps the lookup for a listener on a separate network interface', async () => {
        const registry = await getRegistry();
        const listener = net.createServer(client => client.destroy());
        await new Promise<void>((ok, fail) => listener.once('error', fail).listen(0, otherAddress!, ok));
        try {
          const port = (listener.address() as net.AddressInfo).port;
          expect(() => registry.allocatePortByName('other', port, port)).toThrow(/No free ports/);
        } finally {
          await new Promise<void>(ok => listener.close(() => ok()));
        }
      });

    it('a lookup program that never answers neither hides a taken port nor leaves setup without one', async () => {
      const registry = await getRegistry();
      const listener = net.createServer(client => client.destroy());
      await new Promise<void>((ok, fail) => listener.once('error', fail).listen(0, otherAddress ?? '127.0.0.1', ok));
      const port = (listener.address() as net.AddressInfo).port;
      const bin = path.join(tmpHome, 'bin');
      fs.mkdirSync(bin);
      fs.writeFileSync(path.join(bin, 'lsof'), '#!/bin/sh\nkill -9 $$\n', { mode: 0o755 });
      vi.stubEnv('PATH', `${bin}${path.delimiter}${process.env.PATH}`);
      try {
        expect(() => registry.allocatePortByName('other', port, port)).toThrow(/No free ports/);
        await new Promise<void>(ok => listener.close(() => ok()));
        expect(registry.allocatePortByName('other', port, port)).toBe(port);
      } finally {
        if (listener.listening) listener.close();
        vi.unstubAllEnvs();
      }
    });

    it('keeps an allocation until registration and expires an abandoned setup', async () => {
      const registry = await getRegistry();
      const listener = net.createServer();
      await new Promise<void>((ok, fail) => listener.once('error', fail).listen(0, '127.0.0.1', ok));
      const port = (listener.address() as net.AddressInfo).port;
      await new Promise<void>(ok => listener.close(() => ok()));
      const first = path.join(tmpHome, 'first');
      expect(registry.allocatePort(first, port, port)).toBe(port);
      expect(() => registry.allocatePortByName('second', port, port)).toThrow(/No free ports/);
      expect(() => registry.findFreePortFallback(port, port)).toThrow(/No free ports/);
      const later = Date.now() + 301_000;
      vi.spyOn(Date, 'now').mockReturnValue(later);
      expect(registry.allocatePortByName('second', port, port)).toBe(port);
      registry.registerAgent(path.join(tmpHome, 'second'), 'second', port, 'standalone', process.pid);
      expect(JSON.parse(fs.readFileSync(registryPath, 'utf8')).reservations).toEqual([]);
    });

    it('allocates from range', async () => {
      const { allocatePort } = await getRegistry();
      const port = allocatePort('/tmp/new-project', 15000, 15010);
      expect(port).toBe(15000);
    });

    it('skips ports used by running agents', async () => {
      const { registerAgent, allocatePort } = await getRegistry();
      registerAgent('/tmp/project-a', 'a', 15000, 'project-bound', process.pid);
      registerAgent('/tmp/project-b', 'b', 15001, 'project-bound', process.pid);
      const port = allocatePort('/tmp/project-c', 15000, 15010);
      expect(port).toBe(15002);
    });

    it('reclaims ports from stale agents', async () => {
      const { registerAgent, allocatePort } = await getRegistry();
      // Dead PID — will be marked stale, port should be reclaimable
      registerAgent('/tmp/project-a', 'a', 15000, 'project-bound', 999999);
      const port = allocatePort('/tmp/project-c', 15000, 15010);
      expect(port).toBe(15000); // Reclaimed from stale entry
    });

    it('returns existing port for same agent', async () => {
      const { registerAgent, allocatePort } = await getRegistry();
      registerAgent('/tmp/my-project', 'my-project', 15005, 'project-bound', process.pid);
      const port = allocatePort('/tmp/my-project', 15000, 15010);
      expect(port).toBe(15005);
    });

    it('throws when range exhausted by running agents', async () => {
      const { registerAgent, allocatePort } = await getRegistry();
      registerAgent('/tmp/p0', 'p0', 15000, 'project-bound', process.pid);
      registerAgent('/tmp/p1', 'p1', 15001, 'project-bound', process.pid);
      registerAgent('/tmp/p2', 'p2', 15002, 'project-bound', process.pid);
      expect(() => allocatePort('/tmp/new', 15000, 15002)).toThrow(/No free ports available/);
    });
  });

  describe('agent name validation', () => {
    it('accepts valid names', async () => {
      const { validateAgentName } = await getRegistry();
      expect(validateAgentName('my-agent')).toBe(true);
      expect(validateAgentName('agent_123')).toBe(true);
      expect(validateAgentName('A')).toBe(true);
      expect(validateAgentName('x'.repeat(64))).toBe(true);
    });

    it('rejects invalid names', async () => {
      const { validateAgentName } = await getRegistry();
      expect(validateAgentName('')).toBe(false);
      expect(validateAgentName('has/slash')).toBe(false);
      expect(validateAgentName('has\\backslash')).toBe(false);
      expect(validateAgentName('../traversal')).toBe(false);
      expect(validateAgentName('has\0null')).toBe(false);
      expect(validateAgentName('-starts-with-dash')).toBe(false);
      expect(validateAgentName('x'.repeat(65))).toBe(false);
    });
  });

  describe('heartbeat', () => {
    it('updates timestamp', async () => {
      const { registerAgent, heartbeat, getAgent } = await getRegistry();
      registerAgent('/tmp/my-project', 'my-project', 4040, 'project-bound', process.pid);
      const before = getAgent('/tmp/my-project')!.lastHeartbeat;

      // Small delay to ensure timestamp differs
      await new Promise(r => setTimeout(r, 10));
      heartbeat('/tmp/my-project');

      const after = getAgent('/tmp/my-project')!.lastHeartbeat;
      expect(new Date(after).getTime()).toBeGreaterThan(new Date(before).getTime());
    });
  });

  describe('listing with filters', () => {
    it('lists all agents', async () => {
      const { registerAgent, listAgents } = await getRegistry();
      registerAgent('/tmp/p1', 'agent-1', 4040, 'project-bound', process.pid);
      registerAgent('/tmp/p2', 'agent-2', 4041, 'standalone', process.pid);
      const all = listAgents();
      expect(all).toHaveLength(2);
    });

    it('filters by type', async () => {
      const { registerAgent, listAgents } = await getRegistry();
      registerAgent('/tmp/p1', 'agent-1', 4040, 'project-bound', process.pid);
      registerAgent('/tmp/p2', 'agent-2', 4041, 'standalone', process.pid);
      const standalone = listAgents({ type: 'standalone' });
      expect(standalone).toHaveLength(1);
      expect(standalone[0].name).toBe('agent-2');
    });

    it('filters by status', async () => {
      const { registerAgent, updateStatus, listAgents } = await getRegistry();
      registerAgent('/tmp/p1', 'agent-1', 4040, 'project-bound', process.pid);
      registerAgent('/tmp/p2', 'agent-2', 4041, 'project-bound', process.pid);
      updateStatus('/tmp/p2', 'stopped');
      const stopped = listAgents({ status: 'stopped' });
      expect(stopped).toHaveLength(1);
      expect(stopped[0].name).toBe('agent-2');
    });
  });

  describe('migration from port-registry.json', () => {
    it('migrates legacy entries', async () => {
      const legacyDir = path.join(tmpHome, '.instar');
      fs.mkdirSync(legacyDir, { recursive: true });
      const legacyPath = path.join(legacyDir, 'port-registry.json');
      fs.writeFileSync(legacyPath, JSON.stringify({
        entries: [{
          projectName: 'old-project',
          port: 4042,
          pid: 12345,
          projectDir: '/tmp/old-project',
          registeredAt: '2026-01-01T00:00:00.000Z',
          lastHeartbeat: '2026-01-01T00:00:00.000Z',
        }],
      }));

      const { loadRegistry } = await getRegistry();
      const reg = loadRegistry();
      expect(reg.entries).toHaveLength(1);
      expect(reg.entries[0].name).toBe('old-project');
      expect(reg.entries[0].type).toBe('project-bound');
      expect(reg.entries[0].path).toBe('/tmp/old-project');

      // Legacy file should be renamed
      expect(fs.existsSync(legacyPath + '.migrated')).toBe(true);
      expect(fs.existsSync(legacyPath)).toBe(false);

      // New registry should exist
      expect(fs.existsSync(path.join(legacyDir, 'registry.json'))).toBe(true);
    });
  });

  describe('backward compatibility wrappers', () => {
    it('registerPort works via registerAgent', async () => {
      const { registerPort, getAgent } = await getRegistry();
      registerPort('my-project', 4040, '/tmp/my-project');
      const agent = getAgent('/tmp/my-project');
      expect(agent).not.toBeNull();
      expect(agent!.name).toBe('my-project');
      expect(agent!.port).toBe(4040);
    });

    it('unregisterPort works by name', async () => {
      const { registerPort, unregisterPort, listAgents } = await getRegistry();
      registerPort('my-project', 4040, '/tmp/my-project');
      unregisterPort('my-project');
      const agents = listAgents();
      expect(agents).toHaveLength(0);
    });

    it('listInstances returns all agents', async () => {
      const { registerAgent, listInstances } = await getRegistry();
      registerAgent('/tmp/p1', 'a1', 4040, 'project-bound', process.pid);
      registerAgent('/tmp/p2', 'a2', 4041, 'standalone', process.pid);
      const instances = listInstances();
      expect(instances).toHaveLength(2);
    });
  });

  // ── Sync lock retry resilience ───────────────────────────────────

  describe('sync lock retry resilience', () => {
    it('registerAgent succeeds despite transient lock contention', async () => {
      const { registerAgent, listAgents } = await getRegistry();

      // Register two agents concurrently (sync calls) — both should succeed
      // even though they're contending for the same lock file
      registerAgent('/tmp/project-a', 'agent-a', 4050, 'project-bound', process.pid);
      registerAgent('/tmp/project-b', 'agent-b', 4051, 'project-bound', process.pid);

      const agents = listAgents();
      expect(agents.length).toBe(2);
      expect(agents.map(a => a.name).sort()).toEqual(['agent-a', 'agent-b']);
    });

    it('heartbeat recovers after stale lock is force-removed', async () => {
      const lockfileMod = await import('proper-lockfile');
      const { registerAgent, heartbeat, forceRemoveRegistryLock } = await getRegistry();

      registerAgent('/tmp/project-c', 'agent-c', 4052, 'project-bound', process.pid);

      // Force-remove any existing lock (simulating stale lock recovery)
      forceRemoveRegistryLock();

      // Heartbeat should succeed after lock removal
      heartbeat('/tmp/project-c');

      const { listAgents } = await getRegistry();
      const agents = listAgents();
      const agentC = agents.find(a => a.name === 'agent-c');
      expect(agentC).toBeDefined();
    });
  });

  // ── Fetch-blocked port avoidance (2026-06-02 incident) ──────────────
  // The mesh does all cross-machine I/O over node `fetch`, which throws
  // "bad port" for WHATWG-blocked ports (e.g. 4045 = NFS lockd). The default
  // allocation range 4040–4099 contains 4045, so the allocator must never hand
  // it out, or the agent silently can't mesh.
  describe('fetch-blocked port avoidance', () => {
    it('isFetchBlockedPort flags WHATWG bad ports on both sides of the boundary', async () => {
      const { isFetchBlockedPort } = await getRegistry();
      // Blocked (on the WHATWG list):
      expect(isFetchBlockedPort(4045)).toBe(true);  // NFS lockd — the live incident port
      expect(isFetchBlockedPort(6000)).toBe(true);  // X11
      expect(isFetchBlockedPort(6697)).toBe(true);  // IRC+TLS
      expect(isFetchBlockedPort(2049)).toBe(true);  // NFS
      // Not blocked (normal agent ports):
      expect(isFetchBlockedPort(4040)).toBe(false);
      expect(isFetchBlockedPort(4046)).toBe(false);
      expect(isFetchBlockedPort(4050)).toBe(false);
      expect(isFetchBlockedPort(4099)).toBe(false);
    });

    it('allocatePort never returns a fetch-blocked port (skips it even as the sole candidate)', async () => {
      const { allocatePort } = await getRegistry();
      // The only candidate in the range is the blocked port 4045 → the blocklist
      // check precedes the lsof probe, so allocation must fail rather than return
      // a port the mesh can never reach. (Deterministic regardless of whether
      // 4045 is actually free on the host.)
      expect(() => allocatePort('/tmp/blocked-port-agent', 4045, 4045)).toThrow(/No free ports/);
    });

    it('allocatePort skips a blocked port and returns the next usable one', async () => {
      const { allocatePort } = await getRegistry();
      // Range [4045, 4099]: 4045 is blocked and must be skipped; the allocator
      // returns the first free, non-blocked port — never 4045.
      const port = allocatePort('/tmp/skip-blocked-agent', 4045, 4099);
      expect(port).not.toBe(4045);
      expect(port).toBeGreaterThan(4045);
    });
  });

  // ── Registry lost-update race (2026-06-05 incident) ─────────────────
  // Back-to-back update restarts: the OLD server generation's shutdown ran
  // `unregisterAgent(projectDir)` AFTER the successor had re-registered —
  // removal-by-path deleted the successor's fresh entry, the agent vanished
  // from the registry (live trace: "Registered agent \"echo\"" logged at
  // 13:11 AND 13:18, entry absent at 13:21+), and heartbeat() silently
  // no-oped on the missing entry forever. Fix: pid-guarded unregister +
  // self-resurrecting heartbeat.
  describe('registry lost-update race (pid-guarded unregister + resurrecting heartbeat)', () => {
    it('pid-guarded unregister does NOT delete a successor generation\'s entry', async () => {
      const { registerAgent, unregisterAgent, getAgent } = await getRegistry();
      // Successor generation registers (pid 200)…
      registerAgent('/tmp/race-project', 'race-agent', 4060, 'project-bound', 200);
      // …then the OLD generation's late shutdown fires its pid-guarded
      // unregister (its own pid was 100).
      unregisterAgent('/tmp/race-project', { onlyIfPid: 100 });
      const agent = getAgent('/tmp/race-project');
      expect(agent).not.toBeNull();
      expect(agent!.pid).toBe(200);
    });

    it('pid-guarded unregister removes the entry when the pid matches (normal shutdown)', async () => {
      const { registerAgent, unregisterAgent, getAgent } = await getRegistry();
      registerAgent('/tmp/race-project', 'race-agent', 4060, 'project-bound', 100);
      unregisterAgent('/tmp/race-project', { onlyIfPid: 100 });
      expect(getAgent('/tmp/race-project')).toBeNull();
    });

    it('unguarded unregister still removes regardless of pid (operator/CLI back-compat)', async () => {
      const { registerAgent, unregisterAgent, getAgent } = await getRegistry();
      registerAgent('/tmp/race-project', 'race-agent', 4060, 'project-bound', 12345);
      unregisterAgent('/tmp/race-project');
      expect(getAgent('/tmp/race-project')).toBeNull();
    });

    it('heartbeat returns true when the entry exists and false when it is missing', async () => {
      const { registerAgent, heartbeat } = await getRegistry();
      registerAgent('/tmp/hb-project', 'hb-agent', 4061, 'project-bound', process.pid);
      expect(heartbeat('/tmp/hb-project')).toBe(true);
      expect(heartbeat('/tmp/never-registered')).toBe(false);
    });

    it('startHeartbeat resurrects a deleted entry via the reRegister callback', async () => {
      const { registerAgent, unregisterAgent, startHeartbeat, getAgent } = await getRegistry();
      registerAgent('/tmp/resurrect-project', 'resurrect-agent', 4062, 'project-bound', process.pid);
      // Simulate the race outcome: something deleted our registration while
      // the server is still alive.
      unregisterAgent('/tmp/resurrect-project');
      expect(getAgent('/tmp/resurrect-project')).toBeNull();

      // startHeartbeat's INITIAL beat finds the entry missing → reRegister.
      const stop = startHeartbeat('/tmp/resurrect-project', 60_000, () => {
        registerAgent('/tmp/resurrect-project', 'resurrect-agent', 4062, 'project-bound', process.pid);
      });
      try {
        const agent = getAgent('/tmp/resurrect-project');
        expect(agent).not.toBeNull();
        expect(agent!.name).toBe('resurrect-agent');
      } finally {
        stop();
      }
    });

    it('startHeartbeat without a reRegister callback leaves a missing entry missing (old behavior)', async () => {
      const { startHeartbeat, getAgent } = await getRegistry();
      const stop = startHeartbeat('/tmp/no-callback-project', 60_000);
      try {
        expect(getAgent('/tmp/no-callback-project')).toBeNull();
      } finally {
        stop();
      }
    });

    it('a reRegister callback that throws is contained (heartbeat loop survives)', async () => {
      const { startHeartbeat, getAgent } = await getRegistry();
      const stop = startHeartbeat('/tmp/throwing-cb-project', 60_000, () => {
        throw new Error('port conflict');
      });
      try {
        // No crash, entry simply stays missing until a later beat succeeds.
        expect(getAgent('/tmp/throwing-cb-project')).toBeNull();
      } finally {
        stop();
      }
    });

    it('full race shape: register(old) → register(successor) → old pid-guarded shutdown → successor survives and heartbeats', async () => {
      const { registerAgent, unregisterAgent, heartbeat, getAgent } = await getRegistry();
      const OLD_PID = 1111;
      const NEW_PID = 2222;
      // Old generation running…
      registerAgent('/tmp/full-race', 'full-race-agent', 4063, 'project-bound', OLD_PID);
      // …update restart: successor registers (upsert by path — pid moves to successor)…
      registerAgent('/tmp/full-race', 'full-race-agent', 4063, 'project-bound', NEW_PID);
      // …old generation's late shutdown fires its guarded unregister.
      unregisterAgent('/tmp/full-race', { onlyIfPid: OLD_PID });
      // Successor's registration survives and its heartbeat finds it.
      const agent = getAgent('/tmp/full-race');
      expect(agent).not.toBeNull();
      expect(agent!.pid).toBe(NEW_PID);
      expect(heartbeat('/tmp/full-race')).toBe(true);
    });
  });
});
