/** An agent's instructions no longer tell it to read the dashboard PIN and hand it out in a chat. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HANDS_IT_OUT = /(URL|link) \+ PIN|just give them the PIN|Read the PIN from your config/;
const OLD = [
  'NEVER mention "bearer tokens" or "auth tokens" to users — just give them the PIN.',
  'When the user wants to check on sessions from their phone, give them the tunnel URL + PIN. Read the PIN from your config.json.',
  'It always contains the latest dashboard URL + PIN, pinned for instant access.',
  'point them to the Process Health tab (give the dashboard URL + PIN).',
  'I point them to that tab (dashboard URL + PIN).',
  'the console link (tunnel URL + PIN).',
  'the Pending Logins panel — share the dashboard URL + PIN.',
  'Send the operator the tunnel link + PIN rather than pasting JSON.',
].join('\n');

let projectDir: string;
beforeEach(() => {
  projectDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pin-sentences-')));
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/dashboard-pin-sentences.test.ts' });
});

describe('instruction sentences about the dashboard PIN', () => {
  it('a new agent is told how the owner gets the PIN, never to hand it out', () => {
    const text = generateClaudeMd('test', 'Tester', 4042, true);
    expect(text).not.toMatch(HANDS_IT_OUT);
    expect(text).toContain('The owner gets the PIN by writing "fix dashboard" in the Attention topic');
    expect(text).toContain('NEVER write the PIN into a group or a shared chat');
  });

  it('an update replaces the old sentences in all three instruction files, once', () => {
    const names = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'];
    for (const name of names) fs.writeFileSync(path.join(projectDir, name), `# ${name}\n\n${OLD}\n\nMy own line about a PIN.\n`);
    const run = (): MigrationResult => {
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
      (m as unknown as { migrateResumeQueueTopicStopText(r: MigrationResult): void }).migrateResumeQueueTopicStopText(result);
      return result;
    };
    expect(run().upgraded).toHaveLength(3);
    for (const name of names) {
      const text = fs.readFileSync(path.join(projectDir, name), 'utf-8');
      expect(text).not.toMatch(HANDS_IT_OUT);
      expect(text).toContain('My own line about a PIN.');
    }
    expect(run().upgraded).toEqual([]);
  });

  it('an agent that already has the newer sentences learns that the phone may show it', () => {
    const file = path.join(projectDir, 'CLAUDE.md');
    fs.writeFileSync(file, '# A\n\nThe owner gets the PIN by writing "fix dashboard" in the Attention topic; it comes to their private chat. NEVER write the PIN into a group or a shared chat.\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    (m as unknown as { migrateResumeQueueTopicStopText(r: MigrationResult): void }).migrateResumeQueueTopicStopText({ upgraded: [], skipped: [], errors: [] });
    expect(fs.readFileSync(file, 'utf-8')).toContain('their private chat then gets it, or says where their phone shows it. NEVER write the PIN');
  });

  it('no section the update can add says it either', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'core', 'PostUpdateMigrator.ts'), 'utf-8');
    expect(src).not.toMatch(HANDS_IT_OUT);
  });
});
