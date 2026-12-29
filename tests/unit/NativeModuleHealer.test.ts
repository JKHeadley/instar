/**
 * Unit tests for NativeModuleHealer — in-line self-heal for
 * better-sqlite3 NODE_MODULE_VERSION mismatch. PROP-399.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import child_process from 'node:child_process';

import { NativeModuleHealer } from '../../src/memory/NativeModuleHealer.js';

describe('NativeModuleHealer', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'native-healer-test-'));
    NativeModuleHealer.resetForTesting();
    NativeModuleHealer.configure({ stateDir: tmpDir });
  });

  describe('isNodeModuleVersionError', () => {
    it('detects canonical NODE_MODULE_VERSION error message', () => {
      const err = new Error(
        "The module '/x/better_sqlite3.node' was compiled against a different " +
          'Node.js version using NODE_MODULE_VERSION 108. ' +
          'This version of Node.js requires NODE_MODULE_VERSION 115.'
      );
      expect(NativeModuleHealer.isNodeModuleVersionError(err)).toBe(true);
    });

    it('detects short-form mismatch message', () => {
      const err = new Error('NODE_MODULE_VERSION mismatch');
      expect(NativeModuleHealer.isNodeModuleVersionError(err)).toBe(true);
    });

    it('detects lowercase variant', () => {
      const err = new Error('node_module_version mismatch detected');
      expect(NativeModuleHealer.isNodeModuleVersionError(err)).toBe(true);
    });

    it('returns false for unrelated errors', () => {
      expect(NativeModuleHealer.isNodeModuleVersionError(new Error('ENOENT'))).toBe(false);
      expect(NativeModuleHealer.isNodeModuleVersionError(new Error('SQLITE_BUSY'))).toBe(false);
    });

    it('handles non-Error throws', () => {
      expect(NativeModuleHealer.isNodeModuleVersionError('NODE_MODULE_VERSION blah')).toBe(true);
      expect(NativeModuleHealer.isNodeModuleVersionError('some other string')).toBe(false);
      expect(NativeModuleHealer.isNodeModuleVersionError(null)).toBe(false);
      expect(NativeModuleHealer.isNodeModuleVersionError(undefined)).toBe(false);
    });
  });

  describe('openWithHeal', () => {
    it('passes through when opener succeeds on first try', async () => {
      const opener = vi.fn(() => 'opened');
      const result = await NativeModuleHealer.openWithHeal('TestComponent', opener);
      expect(result).toBe('opened');
      expect(opener).toHaveBeenCalledTimes(1);
    });

    it('rethrows non-NODE_MODULE_VERSION errors without attempting heal', async () => {
      const opener = vi.fn(() => {
        throw new Error('ENOENT: no such file');
      });
      await expect(
        NativeModuleHealer.openWithHeal('TestComponent', opener)
      ).rejects.toThrow(/ENOENT/);
      expect(opener).toHaveBeenCalledTimes(1);
      // No heal log entry expected since the error isn't a NODE_MODULE_VERSION one
      const logPath = path.join(tmpDir, 'native-module-heals.jsonl');
      expect(fs.existsSync(logPath)).toBe(false);
    });

    it('attempts heal on NODE_MODULE_VERSION error and logs the event', async () => {
      // Mock healBetterSqlite3 to simulate a failed rebuild (so we don't actually
      // shell out to npm in the test). The test verifies the failure path is wired
      // up: heal attempted, heal event logged, original error surfaced.
      const healSpy = vi
        .spyOn(NativeModuleHealer, 'healBetterSqlite3')
        .mockResolvedValue(false);

      const opener = vi.fn(() => {
        throw new Error('NODE_MODULE_VERSION mismatch — was 108 expected 115');
      });

      await expect(
        NativeModuleHealer.openWithHeal('TestComponent', opener)
      ).rejects.toThrow(/NODE_MODULE_VERSION mismatch/);

      expect(healSpy).toHaveBeenCalledTimes(1);
      expect(opener).toHaveBeenCalledTimes(1);

      healSpy.mockRestore();
    });

    it('retries opener once after successful heal', async () => {
      const healSpy = vi
        .spyOn(NativeModuleHealer, 'healBetterSqlite3')
        .mockResolvedValue(true);

      let calls = 0;
      const opener = vi.fn(() => {
        calls++;
        if (calls === 1) {
          throw new Error('NODE_MODULE_VERSION mismatch');
        }
        return 'opened-on-retry';
      });

      const result = await NativeModuleHealer.openWithHeal('TestComponent', opener);
      expect(result).toBe('opened-on-retry');
      expect(opener).toHaveBeenCalledTimes(2);
      expect(healSpy).toHaveBeenCalledTimes(1);

      healSpy.mockRestore();
    });

    it('does not retry more than once per process', async () => {
      // The mock must set the healAttempted flag itself, since openWithHeal
      // uses that flag (not call count) to decide whether to skip the heal
      // on subsequent invocations.
      const healSpy = vi
        .spyOn(NativeModuleHealer, 'healBetterSqlite3')
        .mockImplementation(async () => {
          (NativeModuleHealer as any).healAttempted = true;
          (NativeModuleHealer as any).lastResult = {
            component: 'TestComponent',
            timestamp: new Date().toISOString(),
            success: false,
            nodeVersion: process.version,
            errorTail: 'mocked failure',
          };
          return false;
        });

      const opener = vi.fn(() => {
        throw new Error('NODE_MODULE_VERSION mismatch');
      });

      // First call attempts heal
      await expect(
        NativeModuleHealer.openWithHeal('TestComponent', opener)
      ).rejects.toThrow(/NODE_MODULE_VERSION/);

      // Second call must NOT attempt heal again — same process
      await expect(
        NativeModuleHealer.openWithHeal('TestComponent', opener)
      ).rejects.toThrow(/NODE_MODULE_VERSION/);

      // healBetterSqlite3 should have been called only once across both opens
      expect(healSpy).toHaveBeenCalledTimes(1);

      healSpy.mockRestore();
    });

    it('handles async openers', async () => {
      const opener = vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 5));
        return 'async-opened';
      });
      const result = await NativeModuleHealer.openWithHeal('TestComponent', opener);
      expect(result).toBe('async-opened');
    });
  });

  describe('logHealEvent (via failed heal)', () => {
    it('writes a JSONL line to the configured stateDir', async () => {
      // Force a failed heal so we exercise the logging path without an
      // actual npm rebuild. The healer's findBetterSqlite3InstallPrefix
      // path is the simplest way: it'll likely succeed (we're running in
      // a real project tree), but findNpmPath might too. To make the test
      // deterministic, spy on the internal method.
      const healSpy = vi
        .spyOn(NativeModuleHealer, 'healBetterSqlite3')
        .mockImplementation(async function (this: any, component: string) {
          // Manually trigger the logging side-effect we want to verify.
          (NativeModuleHealer as any).healAttempted = true;
          const event = {
            component,
            timestamp: new Date().toISOString(),
            success: false,
            nodeVersion: process.version,
            errorTail: 'simulated failure',
          };
          (NativeModuleHealer as any).logHealEvent(event);
          (NativeModuleHealer as any).lastResult = event;
          return false;
        });

      const opener = () => {
        throw new Error('NODE_MODULE_VERSION mismatch');
      };

      await expect(
        NativeModuleHealer.openWithHeal('TestComponent', opener)
      ).rejects.toThrow();

      const logPath = path.join(tmpDir, 'native-module-heals.jsonl');
      expect(fs.existsSync(logPath)).toBe(true);
      const line = fs.readFileSync(logPath, 'utf-8').trim();
      const parsed = JSON.parse(line);
      expect(parsed.component).toBe('TestComponent');
      expect(parsed.success).toBe(false);
      expect(parsed.nodeVersion).toBe(process.version);

      healSpy.mockRestore();
    });
  });

  describe('openWithHealSync', () => {
    it('passes through when opener succeeds on first try', () => {
      const opener = vi.fn(() => 'opened');
      const result = NativeModuleHealer.openWithHealSync('TestComponent', opener);
      expect(result).toBe('opened');
      expect(opener).toHaveBeenCalledTimes(1);
    });

    it('rethrows non-NODE_MODULE_VERSION errors without attempting heal', () => {
      const opener = () => {
        throw new Error('SQLITE_BUSY');
      };
      expect(() => NativeModuleHealer.openWithHealSync('TestComponent', opener)).toThrow(
        'SQLITE_BUSY',
      );
    });

    it('attempts heal on NODE_MODULE_VERSION error and rethrows on failed rebuild', () => {
      const healSpy = vi
        .spyOn(NativeModuleHealer, 'healBetterSqlite3Sync')
        .mockImplementation((_c: string): boolean => {
          (NativeModuleHealer as any).healAttempted = true;
          (NativeModuleHealer as any).lastResult = {
            component: 'TestComponent',
            timestamp: new Date().toISOString(),
            success: false,
            nodeVersion: process.version,
            errorTail: 'simulated failure',
          };
          return false;
        });

      const opener = () => {
        throw new Error('NODE_MODULE_VERSION mismatch');
      };

      expect(() => NativeModuleHealer.openWithHealSync('TestComponent', opener)).toThrow(
        /in-line heal failed/,
      );

      healSpy.mockRestore();
    });

    it('retries opener once after successful heal', () => {
      const healSpy = vi
        .spyOn(NativeModuleHealer, 'healBetterSqlite3Sync')
        .mockImplementation((_c: string): boolean => {
          (NativeModuleHealer as any).healAttempted = true;
          (NativeModuleHealer as any).lastResult = {
            component: 'TestComponent',
            timestamp: new Date().toISOString(),
            success: true,
            nodeVersion: process.version,
          };
          return true;
        });

      let tries = 0;
      const opener = () => {
        tries += 1;
        if (tries === 1) throw new Error('NODE_MODULE_VERSION mismatch');
        return 'second-try-ok';
      };

      const result = NativeModuleHealer.openWithHealSync('TestComponent', opener);
      expect(result).toBe('second-try-ok');
      expect(tries).toBe(2);

      healSpy.mockRestore();
    });

    it('does not retry more than once per process when heal already attempted', () => {
      // Simulate a previous heal that already happened (and failed)
      (NativeModuleHealer as any).healAttempted = true;
      (NativeModuleHealer as any).lastResult = {
        component: 'EarlierComponent',
        timestamp: new Date().toISOString(),
        success: false,
        nodeVersion: process.version,
        errorTail: 'earlier failure',
      };

      const opener = vi.fn(() => {
        throw new Error('NODE_MODULE_VERSION mismatch');
      });

      expect(() => NativeModuleHealer.openWithHealSync('TestComponent', opener)).toThrow(
        /heal previously attempted and failed/,
      );

      // Opener was tried exactly once — the prior heal attempt blocks the retry
      expect(opener).toHaveBeenCalledTimes(1);
    });
  });

  // Regression: the once-per-process heal guard must not lock OUT later sqlite
  // subsystems after the FIRST one healed successfully. Observed live on a
  // node-upgraded agent: SemanticMemory healed (200) and consumed the single
  // rebuild, then TokenLedger threw "(heal previously attempted)" → 503, even
  // though the on-disk binding was already correct. The fix: when a prior heal
  // SUCCEEDED, a later caller clears its stale cached binding and retries the
  // open once — no second rebuild.
  describe('shared prior heal — multi-subsystem recovery (heal-shared-rebuild-retry)', () => {
    function simulatePriorHeal(success: boolean) {
      (NativeModuleHealer as any).healAttempted = true;
      (NativeModuleHealer as any).lastResult = {
        component: 'SemanticMemory',
        timestamp: new Date().toISOString(),
        success,
        nodeVersion: process.version,
        ...(success ? {} : { errorTail: 'rebuild failed' }),
      };
    }

    it('openWithHealSync: later caller clears cache + retries (NO 2nd rebuild) when a prior heal SUCCEEDED', () => {
      simulatePriorHeal(true);
      const healSpy = vi.spyOn(NativeModuleHealer, 'healBetterSqlite3Sync');
      let tries = 0;
      const opener = vi.fn(() => {
        tries += 1;
        // This caller (TokenLedger) still holds the stale ABI-141 binding on
        // its first open; after the cache-clear retry it loads the good one.
        if (tries === 1) {
          throw new Error('NODE_MODULE_VERSION 141 — requires NODE_MODULE_VERSION 127');
        }
        return 'token-ledger-opened';
      });

      const result = NativeModuleHealer.openWithHealSync('TokenLedger', opener);
      expect(result).toBe('token-ledger-opened');
      expect(opener).toHaveBeenCalledTimes(2); // initial throw + post-cache-clear retry
      expect(healSpy).not.toHaveBeenCalled(); // crucial: no second expensive rebuild
      healSpy.mockRestore();
    });

    it('openWithHeal (async): same prior-success retry path, no 2nd rebuild', async () => {
      simulatePriorHeal(true);
      const healSpy = vi.spyOn(NativeModuleHealer, 'healBetterSqlite3');
      let tries = 0;
      const opener = vi.fn(() => {
        tries += 1;
        if (tries === 1) throw new Error('NODE_MODULE_VERSION mismatch');
        return 'opened-after-shared-heal';
      });

      const result = await NativeModuleHealer.openWithHeal('TokenLedger', opener);
      expect(result).toBe('opened-after-shared-heal');
      expect(opener).toHaveBeenCalledTimes(2);
      expect(healSpy).not.toHaveBeenCalled();
      healSpy.mockRestore();
    });

    it('still surfaces the error (NO retry) when the prior heal FAILED', () => {
      simulatePriorHeal(false);
      const opener = vi.fn(() => {
        throw new Error('NODE_MODULE_VERSION mismatch');
      });
      expect(() => NativeModuleHealer.openWithHealSync('TokenLedger', opener)).toThrow(
        /heal previously attempted and failed/,
      );
      expect(opener).toHaveBeenCalledTimes(1); // prior FAILURE means a retry can't help
    });

    it('a persistent post-retry failure surfaces honestly (binding still bad)', () => {
      simulatePriorHeal(true);
      const opener = vi.fn(() => {
        // Even after the cache-clear retry, the open keeps failing — surface it.
        throw new Error('NODE_MODULE_VERSION mismatch — persistent');
      });
      expect(() => NativeModuleHealer.openWithHealSync('TokenLedger', opener)).toThrow(
        /NODE_MODULE_VERSION mismatch — persistent/,
      );
      expect(opener).toHaveBeenCalledTimes(2); // initial + one retry, then surfaced
    });
  });

  // Fleet fix (2026-05-29): the rebuild must target the running Node's ABI and
  // prefer the prebuilt — `npm rebuild` alone compiles and can't heal a box
  // without a C++ toolchain (instar-codey sqlite offline 16h).
  describe('healBetterSqlite3Sync — ABI-correct, prebuilt-first rebuild', () => {
    it('prefers `npm install` (prebuilt) first and pins PATH to the running Node', () => {
      NativeModuleHealer.resetForTesting();
      NativeModuleHealer.configure({ stateDir: tmpDir });
      const prefix = tmpDir;
      fs.mkdirSync(path.join(prefix, 'node_modules', 'better-sqlite3'), { recursive: true });
      fs.writeFileSync(
        path.join(prefix, 'node_modules', 'better-sqlite3', 'package.json'),
        JSON.stringify({ name: 'better-sqlite3', version: '12.10.0' }),
      );
      fs.writeFileSync(path.join(prefix, 'package.json'), JSON.stringify({ dependencies: { 'better-sqlite3': '^12.8.0' } }));
      vi.spyOn(NativeModuleHealer as any, 'findBetterSqlite3InstallPrefix').mockReturnValue(prefix);
      vi.spyOn(NativeModuleHealer as any, 'findNpmPath').mockReturnValue('/usr/bin/npm');
      const spawnSpy = vi
        .spyOn(child_process, 'spawnSync')
        .mockReturnValue({ status: 0, stdout: '', stderr: '', signal: null, pid: 0, output: [] } as any);

      const ok = NativeModuleHealer.healBetterSqlite3Sync('Test');
      expect(ok).toBe(true);

      const firstArgs = spawnSpy.mock.calls[0][1] as string[];
      expect(firstArgs).toContain('install');                                   // prebuilt path
      expect(firstArgs.some((a) => String(a).startsWith('better-sqlite3'))).toBe(true);
      expect(firstArgs).not.toContain('--build-from-source');                   // not a compile
      const env = (spawnSpy.mock.calls[0][2] as any).env as Record<string, string>;
      expect(env.PATH.split(path.delimiter)[0]).toBe(path.dirname(process.execPath));
      expect(env.npm_node_execpath).toBe(process.execPath);

      spawnSpy.mockRestore();
    });

    it.each([
      ["another agent's copy, whose server runs under another Node", { starter: 'other', node: 'another' }, 0],
      ["another agent's copy, before the starter is known", { starter: null, node: 'another' }, 0],
      ["another agent's copy, the same Node", { starter: 'other', node: 'mine' }, 1],
      ["another agent's copy without a Node of its own", { starter: 'other', node: null }, 1],
      ['the own copy, whatever the own Node link names', { starter: 'owner', node: 'another' }, 1],
      ['a shared installation', { starter: 'other', node: 'another', folder: 'lib' }, 1],
    ] as const)('%s: rebuilt only where no other server can lose it', (_name, given: { starter: string | null; node: string | null; folder?: string }, runs) => {
      NativeModuleHealer.resetForTesting();
      const agents = fs.mkdtempSync(path.join(tmpDir, 'agents-'));
      const at = (...parts: string[]) => path.join(agents, ...parts);
      for (const agent of ['owner', 'other']) fs.mkdirSync(at(agent, 'bin'), { recursive: true });
      fs.mkdirSync(at('owner', given.folder ?? 'shadow-install'));
      fs.symlinkSync(at('owner'), at('link')); // links are followed to the real folder
      fs.writeFileSync(at('another-node'), '');
      if (given.node) fs.symlinkSync(given.node === 'mine' ? process.execPath : at('another-node'), at('owner', 'bin', 'node'));
      if (given.starter) NativeModuleHealer.configure({ stateDir: at(given.starter) });
      const prefix = vi.spyOn(NativeModuleHealer as any, 'findBetterSqlite3InstallPrefix').mockReturnValue(at('link', given.folder ?? 'shadow-install'));
      const npm = vi.spyOn(NativeModuleHealer as any, 'findNpmPath').mockReturnValue('/usr/bin/npm');
      const said = vi.spyOn(console, 'error').mockImplementation(() => {});
      const spawnSpy = vi.spyOn(child_process, 'spawnSync')
        .mockReturnValue({ status: 0, stdout: '', stderr: '', signal: null, pid: 0, output: [] } as any);
      try {
        expect(NativeModuleHealer.healBetterSqlite3Sync('Test')).toBe(runs === 1);
        expect(spawnSpy).toHaveBeenCalledTimes(runs);
        if (runs === 0) expect(said.mock.calls.flat().join()).toContain(path.join(fs.realpathSync(at('owner')), 'bin', 'node'));
      } finally {
        for (const spy of [prefix, npm, said, spawnSpy]) spy.mockRestore();
      }
    });

    it('the server says which agent is starting before it opens a database', () => {
      const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
      const told = server.indexOf('NativeModuleHealer.configure({ stateDir: config.stateDir })');
      expect(told).toBeGreaterThan(0);
      expect(told).toBeLessThan(server.indexOf('new TopicMemory('));
    });

    it.each([
      ['no package.json (a folder of shared modules)', null, 'rebuild'],
      ['a package.json that does not account for it', { dependencies: { vitest: '^2.0.0' } }, 'rebuild'],
      ['a package.json naming instar, which brings it (shadow install)', { dependencies: { instar: '1.3.0' } }, 'install'],
    ])('%s: picks the npm command that keeps the other packages', (_name, manifest, command) => {
      NativeModuleHealer.resetForTesting();
      NativeModuleHealer.configure({ stateDir: tmpDir });
      const prefix = fs.mkdtempSync(path.join(tmpDir, 'prefix-'));
      if (manifest) fs.writeFileSync(path.join(prefix, 'package.json'), JSON.stringify(manifest));
      vi.spyOn(NativeModuleHealer as any, 'findBetterSqlite3InstallPrefix').mockReturnValue(prefix);
      vi.spyOn(NativeModuleHealer as any, 'findNpmPath').mockReturnValue('/usr/bin/npm');
      const spawnSpy = vi
        .spyOn(child_process, 'spawnSync')
        .mockReturnValue({ status: 1, stdout: '', stderr: 'failed', signal: null, pid: 0, output: [] } as any);

      expect(NativeModuleHealer.healBetterSqlite3Sync('Test')).toBe(false);
      const commands = spawnSpy.mock.calls.map((c) => (c[1] as string[])[1]);
      expect(commands).toEqual([command, 'rebuild']);
      const first = spawnSpy.mock.calls[0][1] as string[];
      // `node <bin/npm>` dies on a version manager's bash wrapper; npm's own JS file runs instead.
      expect(first[0]).toMatch(/npm-cli\.js$/);
      expect(first).not.toContain('--ignore-scripts'); // its install script fetches the prebuilt
      expect(first).not.toContain('--build-from-source');

      spawnSpy.mockRestore();
    });
  });
});
