import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const QUESTION = 'Does this change make anything a session loads or keeps smaller? If so, show evidence for every one of the seven obligations.';
const MARKER = '<!-- INSTAR:SMALLER_CONTEXT_QUESTION -->';
const before = [
  '---', 'name: spec-converge', 'description: Review specs', '---', '# /spec-converge', '',
  '**Internal reviewers (Claude subagents):**', '', '- **Lessons-aware.** Existing review.', '',
  '**The lessons-aware reviewer is not optional**, even in short rounds.', '', 'Local instruction to preserve.', '',
].join('\n');
let home: string;

function seed(root: string, text = before): string {
  const file = path.join(home, root, 'skills/spec-converge/SKILL.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}
function update() {
  const m = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4042, hasTelegram: false, projectName: 'question-test' });
  const run = ['migrate', 'migrateSpecConformanceNotChecked', 'migrateSpecSmallerContextQuestion'];
  for (const name of Object.getOwnPropertyNames(PostUpdateMigrator.prototype)) {
    if (name.startsWith('migrate') && !run.includes(name)) vi.spyOn(m as any, name).mockImplementation(() => {});
  }
  return m.migrate();
}
beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-smaller-context-')); });
afterEach(() => { vi.restoreAllMocks(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/spec-smaller-context-cleanup' }); });

describe('the smaller-context question reaches the reviewers of a spec', () => {
  it('stands once in the bundled skill', () => {
    const bundled = fs.readFileSync(path.resolve('skills/spec-converge/SKILL.md'), 'utf8');
    expect(bundled.split(QUESTION).length - 1).toBe(1);
  });

  it('reaches installed copies on update, beside the not-checked rule, and a second update changes nothing', () => {
    const files = ['.instar', '.claude', '.agents'].map(root => seed(root));
    const result = update();
    expect(result.errors.filter(x => x.includes('spec-converge'))).toEqual([]);
    const first = files.map(file => fs.readFileSync(file, 'utf8'));
    for (const text of first) {
      expect(text.split(QUESTION).length - 1).toBe(1);
      expect(text).toContain('<!-- INSTAR:CONFORMANCE_NOT_CHECKED -->');
      expect(text).toContain('Local instruction to preserve.');
      expect(text.indexOf(MARKER)).toBeLessThan(text.indexOf('**The lessons-aware reviewer is not optional**'));
    }
    update();
    expect(files.map(file => fs.readFileSync(file, 'utf8'))).toEqual(first);
  });

  it('leaves a copy whose question block was edited as it is', () => {
    const text = before.replace('**The lessons', `${MARKER}\nMy own question.\n<!-- /INSTAR:SMALLER_CONTEXT_QUESTION -->\n\n**The lessons`);
    const file = seed('.agents', text);
    const result = update();
    expect(result.skipped.some(x => x.includes('smaller-context question') && x.includes('missing, edited or ambiguous anchor'))).toBe(true);
    const after = fs.readFileSync(file, 'utf8');
    expect(after).toContain('My own question.');
    expect(after).not.toContain(QUESTION);
  });
});
