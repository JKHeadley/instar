/** An agent's instructions no longer forbid it to restart a machine its operator has given it. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MACHINE_MAINTENANCE_CLAUDEMD_SECTION, MACHINE_WEDGE_CLAUDEMD_SECTION, PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** The two old sentences as installed agents have them. */
const OLD = ['Never run a restart or `sudo shutdown` by hand.', 'never call a machine healthy from unread families, and never run a restart by hand.'];
const FORBIDS_ALWAYS = /never run a restart|never restart a machine myself|Only their tap on that card restarts|instead of acting myself/i;
const GIVEN = /given (it to )?me/;
const ATTENDED = /a computer a person works on\W+restarts only by their tap/i;

let projectDir: string;
beforeEach(() => {
  projectDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'machine-restart-')));
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/machine-restart-sentences.test.ts' });
});

describe('instruction sentences about restarting a machine', () => {
  it('all four sections tell a machine given to the agent from one a person works on', () => {
    const note = (name: string) => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'data', 'awareness', name), 'utf-8');
    for (const text of [MACHINE_MAINTENANCE_CLAUDEMD_SECTION(4042), MACHINE_WEDGE_CLAUDEMD_SECTION(4042), note('machine-restart-now.md')]) {
      expect(text).not.toMatch(FORBIDS_ALWAYS);
      expect(text).toMatch(GIVEN);
      expect(text).toMatch(ATTENDED);
    }
    expect(note('machine-care-page.md')).not.toMatch(FORBIDS_ALWAYS);
    expect(note('machine-restart-now.md')).toContain('If I do not know whose machine it is, I treat it as one a person works on.');
    expect(note('machine-restart-now.md')).toContain('I wait if another restart is counting down, or if an operating system update, disk operation or firmware update is underway. If I cannot check that, I read it again, and if it stays unknown I send the card; if that is refused, I tell the operator why and leave the machine running.');
    expect(note('machine-restart-now.md')).toContain('and it is not one given to me (below), I send them the Restart now card');
  });

  it('an update replaces the old sentences in the three instruction files, once', () => {
    const update = (): string[] => {
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
      (m as unknown as { migrateResumeQueueTopicStopText(r: MigrationResult): void }).migrateResumeQueueTopicStopText(result);
      return result.upgraded;
    };
    const files = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'].map((name) => path.join(projectDir, name));
    for (const f of files) fs.writeFileSync(f, `${OLD.join('\n')}\nMy own line about restarts.\n`);
    expect(update()).toHaveLength(3);
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf-8');
      expect(text).not.toMatch(FORBIDS_ALWAYS);
      expect(text.match(new RegExp(ATTENDED, 'gi'))).toHaveLength(2);
      expect(text).toContain('My own line about restarts.');
    }
    expect(update()).toEqual([]);
  });
});
