/**
 * The sync-call recorder is wired into the real boot (CMT-2098): startServer installs it on the loaded
 * config before any subsystem, so a production file save that is slow leaves a line. The order
 * is read from server.ts itself; no server or program is started.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EvolutionArchive } from '../../src/core/EvolutionArchive.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { installSyncCallRecorder, SYNC_CALLS_FILE, type SyncCallRecorder } from '../../src/monitoring/SyncCallRecorder.js';

describe('timedSync is alive on the boot path', () => {
  let dir = ''; let rec: SyncCallRecorder | null = null;
  afterEach(() => { rec?.uninstall(); rec = null; if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/timed-sync-wiring-alive.test.ts' }); });

  it('startServer installs it first, on the loaded config', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'server.ts'), 'utf-8');
    const body = src.slice(src.indexOf('export async function startServer('));
    const statements = body.split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
    expect(statements[0]).toBe('const config = loadConfig(options.dir);');
    expect(statements[1]).toMatch(/^installSyncCallRecorder\(config as /);
  });

  it('a config file on disk yields a start line and a named line', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timed-sync-boot-'));
    fs.mkdirSync(path.join(dir, '.instar'));
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ projectName: 'timed-sync-boot', port: 4999, monitoring: { syncCallRecorder: { thresholdMs: 0 } } }));
    // The fields startServer passes, read from the file on disk (loadConfig itself looks for real programs, so it is not called here).
    const config = { ...(JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf-8')) as { monitoring: { syncCallRecorder: { thresholdMs: number } } }), projectDir: dir };
    rec = installSyncCallRecorder(config);
    expect(rec).not.toBeNull();
    const archive = new EvolutionArchive(path.join(dir, '.instar'));
    archive.write(archive.read());
    const file = path.join(config.projectDir, SYNC_CALLS_FILE);
    const text = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : '');
    for (let i = 0; i < 250 && !text().includes('EvolutionArchive.write'); i++) await new Promise((r) => setTimeout(r, 20));
    expect(text()).toContain('"cmd":"start"');
    expect(text()).toContain('"cmd":"EvolutionArchive.write"');
  });
});
