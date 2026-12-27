/** An updated agent's CLAUDE.md says that never-silent conversations are on for every agent (docs/specs/never-silent-conversation.md §3.8). */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { NEVER_SILENT_CLAUDEMD_SECTION, PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('PostUpdateMigrator: never-silent conversations', () => {
  const now = '`monitoring.neverSilent.enabled` is false; without a setting it is on';
  const before = '`monitoring.neverSilent.enabled`; on for development agents';
  let dir: string;
  let file: string;
  const migrate = () => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    (m as unknown as { migrateClaudeMd: (r: typeof result) => void }).migrateClaudeMd(result);
    expect(result.errors).toEqual([]);
    return fs.readFileSync(file, 'utf8');
  };
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-never-silent-mig-'));
    file = path.join(dir, 'CLAUDE.md');
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-neverSilent.test.ts' }); });

  it('corrects the old line once and leaves the rest of the file alone', () => {
    fs.writeFileSync(file, `# CLAUDE.md\n${NEVER_SILENT_CLAUDEMD_SECTION(4042).replace(now, before)}\nMy own note.\n`);
    const once = migrate();
    expect(once).not.toContain(before);
    expect(once.split(now)).toHaveLength(2);
    expect(once).toContain('My own note.');
    expect(migrate()).toBe(once);
  });

  it('gives a file without the section the new text', () => {
    fs.writeFileSync(file, '# CLAUDE.md\n');
    expect(migrate().split(now)).toHaveLength(2);
  });
});
