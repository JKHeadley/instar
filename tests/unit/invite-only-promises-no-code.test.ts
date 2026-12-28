/**
 * Nothing makes or checks an invite code, so neither the setup nor the agent's own text promises one.
 * An existing agent gets the true line on update, but only in place of the untouched stock line.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ContextHierarchy } from '../../src/core/ContextHierarchy.js';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const STOCK = '- `invite-only` — requires invite code';
const TRUE_LINE = '- `invite-only` — only people the owner adds; whoever asks is told so, and the owner is not notified';

describe('what invite-only means', () => {
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'invite-only-text-'));
    file = path.join(dir, '.instar', 'context', 'architecture.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/invite-only-promises-no-code.test.ts' }));

  const update = (): MigrationResult => {
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4040, hasTelegram: false, projectName: 'made-up' });
    (migrator as unknown as { migrateInviteOnlyContext(r: MigrationResult): void }).migrateInviteOnlyContext(result);
    return result;
  };
  const after = (text: string) => {
    fs.writeFileSync(file, text);
    const { upgraded, errors } = update();
    expect(errors).toEqual([]);
    return { text: fs.readFileSync(file, 'utf-8'), changed: upgraded.length };
  };

  it('a new agent reads who adds people, and the setup offers no code', () => {
    new ContextHierarchy({ stateDir: path.join(dir, '.instar'), projectDir: dir, projectName: 'made-up' }).initialize();
    const text = fs.readFileSync(file, 'utf-8');
    expect(text.split('\n')).toContain(TRUE_LINE);
    expect(text).not.toContain('invite code');
    const setup = fs.readFileSync(path.join(process.cwd(), '.claude/skills/setup-wizard/SKILL.md'), 'utf-8');
    expect(setup).toContain('"Only people I add myself. I am not told when someone asks to join." → `invite-only`');
    expect(setup).not.toContain('Anyone with an invite code');
  });

  it.each([['\n'], ['\r\n']])('an existing agent gets the true line once, and everything else stays (line end %j)', (end) => {
    const text = (line: string) => ['# My own title', '- `open` — anyone can register', line, '- `admin-only` — only me', ''].join(end);
    expect(after(text(STOCK))).toEqual({ text: text(TRUE_LINE), changed: 1 });
    expect(update().upgraded).toEqual([]);
    expect(fs.readFileSync(file, 'utf-8')).toBe(text(TRUE_LINE));
  });

  it('the line is also found at the very end of the file', () => {
    expect(after(`# Title\n${STOCK}`)).toEqual({ text: `# Title\n${TRUE_LINE}`, changed: 1 });
  });

  it.each([
    ['an edited line', `${STOCK}, ask me`],
    ['a quoted line', `> ${STOCK}`],
    ['the line twice', `${STOCK}\n${STOCK}`],
    ['a file without the line', '# Title'],
  ])('%s stays as it is', (_name, body) => {
    const text = `${body}\n`;
    expect(after(text)).toEqual({ text, changed: 0 });
  });

  it('the whole update runs this step, and an agent without the file gets none', () => {
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4040, hasTelegram: false, projectName: 'made-up' });
    migrator.migrate();
    expect(fs.existsSync(file)).toBe(false);
    fs.writeFileSync(file, `${STOCK}\n`);
    migrator.migrate();
    expect(fs.readFileSync(file, 'utf-8')).toBe(`${TRUE_LINE}\n`);
  });
});
