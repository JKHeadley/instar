/**
 * Migration parity for the host-wide spawn cap (docs/specs/host-wide-spawn-cap.md D3): an existing
 * agent's "Fork-Bomb Spawn Cap" CLAUDE.md section is rewritten in place to describe the shared
 * number and the new status fields (content-sniffed on the OLD wording, idempotent); the template
 * emits the new wording for a fresh agent, so a fresh init never double-patches.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };

const OLD = 'subprocesses run AT ONCE across every compliant Instar process on the host (default 8). It is the structural answer to the 2026-06-20 OOM fork-bomb';
const NEW = 'with the host-wide shared cap every process on the machine enforces the HIGHEST live declared value under a memory ceiling';

describe('PostUpdateMigrator — host-wide spawn cap section rewrite', () => {
  let projectDir: string;
  let claudeMdPath: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-spawncap-mig-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });
  afterEach(() => SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-hostWideSpawnCapRewrite.test.ts:cleanup' }));

  const run = () => {
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4321, hasTelegram: false, projectName: 'test' });
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
    return result;
  };

  it('rewrites an existing agent\'s old sentence and status line once, then holds', () => {
    fs.writeFileSync(claudeMdPath, `# CLAUDE.md\n\n**Fork-Bomb Spawn Cap (host-wide concurrent-LLM-subprocess ceiling)** — a host-local counting semaphore bounds how many \`claude -p\`/\`codex exec\` ${OLD} (~230-289 concurrent spawns).\n- Status: \`curl http://localhost:4321/spawn-limiter\` → \`{ cap, liveHolders, available, saturated, waiters, acquireMs, waitersMax }\` (Registry First — read it, never guess).\n`);
    const r1 = run();
    const after1 = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after1).not.toContain(OLD);
    expect(after1).toContain(NEW);
    expect(after1).toContain('effectiveCapSource');
    expect(r1.upgraded.some((u) => u.includes('host-wide shared cap'))).toBe(true);
    const r2 = run();
    expect(fs.readFileSync(claudeMdPath, 'utf-8')).toBe(after1);
    expect(r2.upgraded.some((u) => u.includes('host-wide shared cap'))).toBe(false);
  });

  it('a fresh agent gets the new wording from the template and the migration leaves it alone', () => {
    const fresh = generateClaudeMd({ projectName: 'fresh', port: 4321 } as never);
    expect(fresh).toContain(NEW);
    expect(fresh).not.toContain(OLD);
    fs.writeFileSync(claudeMdPath, fresh);
    const r = run();
    expect(r.upgraded.some((u) => u.includes('host-wide shared cap'))).toBe(false);
  });
});
