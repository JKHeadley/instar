/** S2251 — every agent learns that an update nobody asked for waits, and an installed reply script is replaced. */
import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator, SURFACE_REFERRAL_CLAUDEMD_SECTION, WAITING_UPDATE_CLAUDEMD_MARKER, WAITING_UPDATE_CLAUDEMD_SECTION } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-waitingUpdate.test.ts:cleanup' }); });
function migrated(before: string): string {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-waiting-update-')); dirs.push(projectDir);
  fs.mkdirSync(path.join(projectDir, '.instar'));
  const file = path.join(projectDir, 'CLAUDE.md'); fs.writeFileSync(file, before);
  const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' }) as unknown as { migrateClaudeMd(r: unknown): void };
  for (let run = 0; run < 2; run++) migrator.migrateClaudeMd({ upgraded: [], skipped: [], errors: [] });
  return fs.readFileSync(file, 'utf8');
}
const times = (text: string) => text.split(WAITING_UPDATE_CLAUDEMD_MARKER).length - 1;

describe('CLAUDE.md: an update nobody asked for waits', () => {
  it('a new agent has the line once, and an update adds no second one', () => {
    const fresh = generateClaudeMd('test', 'Test', 4042, false);
    expect(fresh).toContain(`${SURFACE_REFERRAL_CLAUDEMD_SECTION}\n\n${WAITING_UPDATE_CLAUDEMD_SECTION}`);
    expect(times(migrated(fresh))).toBe(1);
  });
  it('an existing agent gets it once, also when the paragraph before it was reworded', () => {
    expect(migrated('# CLAUDE.md\n')).toContain(WAITING_UPDATE_CLAUDEMD_SECTION);
    expect(times(migrated('# CLAUDE.md\n\n**Sending the operator to a page: link, words, and look first.** My own words.\n'))).toBe(1);
  });
});
