import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { npmPackJson } from '../helpers/npmPackJson.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

type PackEntry = { filename: string; files: Array<{ path: string }> };

describe('PostUpdateMigrator package template shape', () => {
  const tempDirs: string[] = [];
  // One real `npm pack` serves both cases: its --json entry carries the same
  // file list a --dry-run prints, plus the tarball the migrator case extracts.
  // Packing twice walked and listed the whole package twice.
  let packDir = '';
  let packEntry: PackEntry | undefined;

  beforeAll(() => {
    packDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pack-template-shape-pack-'));

    const builtMigrator = path.join(repoRoot, 'dist', 'core', 'PostUpdateMigrator.js');
    if (process.env.LOCAL_VERIFY_PROGRESS_FILE) {
      // Local Verify builds this checkout before it starts the parallel lanes.
      // Rebuilding here rewrites the files that the graph fixture is freezing.
      expect(fs.existsSync(builtMigrator), 'Local Verify must build before the test lanes start').toBe(true);
    } else {
      // Standalone integration runs still build the current source before packing.
      execFileSync(process.execPath, [path.join(repoRoot, 'node_modules', 'typescript-native', 'bin', 'tsc')], {
        cwd: repoRoot,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    }

    packEntry = npmPackJson<PackEntry[]>(repoRoot, ['--pack-destination', packDir])[0];
  }, 120_000);

  afterAll(() => {
    if (!packDir) return;
    SafeFsExecutor.safeRmSync(packDir, {
      recursive: true,
      force: true,
      operation: 'tests/integration/PostUpdateMigrator-packageTemplateShape.test.ts cleanup',
    });
  });

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      SafeFsExecutor.safeRmSync(dir, {
        recursive: true,
        force: true,
        operation: 'tests/integration/PostUpdateMigrator-packageTemplateShape.test.ts cleanup',
      });
    }
  });

  it('publishes free-text guard under src/templates even when dist/templates is absent', () => {
    const files = new Set(packEntry?.files.map(file => file.path) ?? []);

    expect(files.has('src/templates/hooks/free-text-guard.sh')).toBe(true);
    expect([...files].some(file => file.startsWith('dist/templates/'))).toBe(false);
  });

  it('runs the packed compiled migrator with only the packaged source-template layout', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pack-template-shape-'));
    tempDirs.push(tmp);

    const tarball = packEntry?.filename;
    expect(tarball).toBeTruthy();

    const extractDir = path.join(tmp, 'extract');
    fs.mkdirSync(extractDir, { recursive: true });
    execFileSync('tar', ['-xzf', path.join(packDir, tarball!), '-C', extractDir], {
      cwd: repoRoot,
      stdio: 'ignore',
    });

    const packageDir = path.join(extractDir, 'package');
    const agentDir = path.join(tmp, 'agent');
    fs.mkdirSync(agentDir, { recursive: true });
    fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(packageDir, 'node_modules'), 'dir');
    expect(fs.existsSync(path.join(packageDir, 'src', 'templates', 'hooks', 'free-text-guard.sh'))).toBe(true);
    expect(fs.existsSync(path.join(packageDir, 'dist', 'templates'))).toBe(false);

    const originalCwd = process.cwd();
    process.chdir(tmp);
    try {
      const migratorUrl = pathToFileURL(path.join(packageDir, 'dist', 'core', 'PostUpdateMigrator.js')).href;
      const { PostUpdateMigrator } = await import(
        `${migratorUrl}?packagedSmoke=${Date.now()}`
      );
      const result = { upgraded: [], skipped: [], errors: [] };
      const migrator = new PostUpdateMigrator({
        projectDir: agentDir,
        stateDir: path.join(agentDir, '.instar'),
        port: 4044,
        hasTelegram: true,
        projectName: 'packaged-template-smoke',
      });

      (migrator as unknown as {
        migrateHooks(result: { upgraded: string[]; skipped: string[]; errors: string[] }): void;
      }).migrateHooks(result);

      const installedHook = path.join(agentDir, '.instar', 'hooks', 'instar', 'free-text-guard.sh');
      const sourceTemplate = path.join(packageDir, 'src', 'templates', 'hooks', 'free-text-guard.sh');

      expect(fs.readFileSync(installedHook, 'utf-8')).toBe(fs.readFileSync(sourceTemplate, 'utf-8'));
      expect(result.errors.filter(error => error.includes('free-text-guard'))).toEqual([]);
      expect(result.upgraded.some(entry => entry.includes('free-text-guard.sh'))).toBe(true);
    } finally {
      process.chdir(originalCwd);
    }
  });
});
