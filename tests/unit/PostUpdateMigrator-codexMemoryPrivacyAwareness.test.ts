import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const marker = '| Can the current engine serve private members? |';
const change = 'CLAUDE.md: added effective-engine memory privacy to Registry First';
const lookup = (text: string) => text.split('\n').find((line) => line.startsWith(marker));

describe('effective-engine privacy Registry First awareness', () => {
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-privacy-awareness-'));
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    file = path.join(dir, 'CLAUDE.md');
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-codexMemoryPrivacyAwareness.test.ts' }));
  const migrate = () => {
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4321, hasTelegram: false, projectName: 'fixture' });
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    (migrator as unknown as { migrateClaudeMd(result: unknown): void }).migrateClaudeMd(result);
    return result;
  };

  it('puts the lookup once in the core Registry First table for new agents', () => {
    const generated = generateClaudeMd('fixture', 'Fixture', 4321, false);
    expect(generated.split(marker).length - 1).toBe(1);
    expect(lookup(generated)).toContain('GET /memory-privacy');
    expect(lookup(generated)).toContain('Never infer Codex readiness from a Claude version');
  });

  it('adds the same lookup once to an existing known core table and keeps custom notes', () => {
    const generated = generateClaudeMd('fixture', 'Fixture', 4321, false);
    fs.writeFileSync(file, generated.split('\n').filter((line) => !line.startsWith(marker)).join('\n') + '\n## My Notes\nKeep this custom text.\n');
    expect(migrate().upgraded).toContain(change);
    const after = fs.readFileSync(file, 'utf8');
    expect(lookup(after)).toBe(lookup(generated));
    expect(after).toContain('Keep this custom text.');
    expect(after.split(marker).length - 1).toBe(1);
    expect(migrate().upgraded).not.toContain(change);
    expect(fs.readFileSync(file, 'utf8').split(marker).length - 1).toBe(1);
  });

  it('does not duplicate or overwrite a customized existing lookup', () => {
    const custom = `${marker} Check the current engine with my additional notes. |`;
    fs.writeFileSync(file, '# Agent\n\n| What can I do? | `GET /capabilities` |\n' + custom + '\n');
    expect(migrate().upgraded).not.toContain(change);
    expect(lookup(fs.readFileSync(file, 'utf8'))).toBe(custom);
  });

  it('does not fabricate a Registry First table in a hand-authored document', () => {
    fs.writeFileSync(file, '# My Agent\n\nMy instructions do not have a generated registry table.\n');
    expect(migrate().upgraded).not.toContain(change);
    expect(fs.readFileSync(file, 'utf8')).not.toContain(marker);
  });
});
