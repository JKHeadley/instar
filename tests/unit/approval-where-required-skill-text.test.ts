// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * Approval only where required — instruction text and its migration
 * (Echo Bugs topic 10000002791, spec docs/specs/approval-asks-only-where-required.md).
 *
 * The founding case: a build session told the operator "the repository only counts
 * a GitHub approval from someone other than the account that pushed it" because the
 * instar-dev skill still described a ruleset setting removed months earlier, and
 * both skills called approval "the user's step". Covered here:
 *  - the bundled skills carry every new sentence and none of the old ones;
 *  - the migration replaces only those sentences in the canonical copy and both
 *    renderings, re-stamps an in-sync rendering, keeps unrelated edits, reports a
 *    customized sentence, and is idempotent;
 *  - the core "PR links ask for the review" section: template and migration text
 *    are equal, and a full-layout CLAUDE.md is reworded in place once.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APPROVAL_WHERE_REQUIRED_SKILL_TEXT, applySkillSentenceChanges } from '../../src/core/approvalWhereRequiredSkillText.js';
import {
  PostUpdateMigrator, skillBodyHash, PR_LINK_REVIEW_SECTION_BODY, PR_LINK_REVIEW_SECTION_BODY_V1,
} from '../../src/core/PostUpdateMigrator.js';
import { getAgencyPrinciples, installBuiltinSkills } from '../../src/commands/init.js';
import { buildLearnEvidence } from '../../src/core/LearnSkillBridge.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import yaml from 'js-yaml';

const REPO = path.resolve(__dirname, '..', '..');
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/approval-where-required-skill-text.test.ts' });
});

type Result = { upgraded: string[]; skipped: string[]; errors: string[] };
const run = (projectDir: string): Result => {
  const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  const result: Result = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateApprovalWhereRequired(r: Result): void }).migrateApprovalWhereRequired(result);
  return result;
};

/** The stock pre-change text of a bundled skill: every `next` turned back into its `prior`. */
function priorText(skill: string): string {
  const bundled = fs.existsSync(path.join(REPO, 'skills', skill, 'SKILL.md'))
    ? path.join(REPO, 'skills', skill, 'SKILL.md')
    : path.join(REPO, '.claude', 'skills', skill, 'SKILL.md');
  let text = fs.readFileSync(bundled, 'utf8');
  const entry = APPROVAL_WHERE_REQUIRED_SKILL_TEXT.find((e) => e.skill === skill)!;
  for (const c of entry.changes) text = text.split(c.next).join(c.prior);
  return text;
}
const stamp = (raw: string, hash: string) => raw.replace(/^(---\n[\s\S]*?)(\n---\n)/, `$1\nx-instar-stamp: ${hash}$2`);

describe('memory-hygiene learning example', () => {
  const old = `-d '{"category":"memory","insight":"...","confidence":"high"}'`;
  const fresh = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-example-'));
    dirs.push(root);
    installBuiltinSkills(path.join(root, '.claude', 'skills'), 4042);
    return root;
  };
  const file = (root: string, folder: string) => path.join(root, folder, 'skills/memory-hygiene/SKILL.md');
  const payload = (text: string) => text.split('/evolution/learnings')[1].match(/-d '([^']+)'/)![1];

  it('lists undated and overdue lines without editing memory', () => {
    const root = fresh();
    const text = fs.readFileSync(file(root, '.claude'), 'utf8');
    const script = text.split("python3 - <<'MEMORY_LINES'\n")[1]?.split('\nMEMORY_LINES')[0];
    expect(script).toBeTruthy();
    const day = (age: number) => {
      const date = new Date();
      date.setDate(date.getDate() - age);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    };
    const notes = ['Waiting for a build', day(15) + ' OPEN', day(14) + ' open', 'reopened', '2025-02-30 waiting', day(1) + ' waiting', '- checked ' + day(1) + ' ' + day(30) + ' still open'].join('\n');
    const memory = path.join(root, '.instar/MEMORY.md');
    fs.writeFileSync(memory, notes);
    expect(execFileSync('python3', ['-'], { input: script!, cwd: root, encoding: 'utf8' })).toBe('1\n2\n5\n');
    expect(fs.readFileSync(memory, 'utf8')).toBe(notes);
  });

  it('keeps event dates when adding or renewing a review date', () => {
    const text = fs.readFileSync(file(fresh(), '.claude'), 'utf8');
    expect(text).toContain('Put the review date in front, after a list mark: checked YYYY-MM-DD.');
    expect(text).toContain("Replace only an earlier 'checked' date.");
    expect(text).toContain('Never change or remove a date that says when something happened or was said.');
    expect(text).toContain('Start every new note with the date (YYYY-MM-DD); if something is still open, say how to check it.');
  });

  it('adds the review to installed skills once and keeps local additions', () => {
    const root = fresh();
    const copy = file(root, '.claude');
    const current = fs.readFileSync(copy, 'utf8');
    const prior = current.replace(/### Review unresolved notes[\s\S]*?Evaluate the rest of the file against these criteria:/, 'Evaluate each entry against these criteria:');
    fs.writeFileSync(copy, prior + '\nLocal addition');
    expect(run(root).errors).toEqual([]);
    const updated = fs.readFileSync(copy, 'utf8');
    expect(updated).toContain('### Review unresolved notes');
    expect(updated).toBe(current + '\nLocal addition');
    expect(run(root).upgraded).toEqual([]);
  });

  it('measures the index a session loads, on fresh installs and once on installed skills', () => {
    const root = fresh();
    const copy = file(root, '.claude');
    const current = fs.readFileSync(copy, 'utf8');
    const step = current.split('### 4. Size Check')[1]?.split('### 5. Organization')[0] ?? '';
    const script = step.split('~~~sh\n')[1]?.split('\n~~~')[0];
    expect(script).toBeTruthy();
    const measure = () => execFileSync('sh', ['-c', script!], { cwd: root, encoding: 'utf8' }).trim().split(/\s+/);
    expect(measure()).toEqual(['no', 'index']); // said plainly, so that silence means the command failed
    const index = path.join(root, '.instar/agent-memory/MEMORY.md');
    fs.mkdirSync(path.dirname(index), { recursive: true });
    fs.writeFileSync(index, 'é\n'.repeat(3)); // bytes count, not characters
    expect(measure()).toEqual(['3', '9', '.instar/agent-memory/MEMORY.md']);

    const prior = current.replace(/Then measure Claude Code's auto-memory index\.[\s\S]*?(?=### 5\. Organization)/, '');
    expect(prior).not.toBe(current);
    fs.writeFileSync(copy, prior + '\nLocal addition');
    expect(run(root).errors).toEqual([]);
    expect(fs.readFileSync(copy, 'utf8')).toBe(current + '\nLocal addition');
    expect(run(root).upgraded).toEqual([]);
    const own = prior.replace('propose removing them.', 'ask me first.');
    fs.writeFileSync(copy, own);
    const again = run(root);
    expect(again.upgraded).toEqual([]);
    expect(again.skipped.some((line) => line.includes('memory-hygiene') && line.includes('customized'))).toBe(true);
    expect(fs.readFileSync(copy, 'utf8')).toBe(own);
  });

  it('teaches dated notes on fresh installs and upgrades', () => {
    const projectDir = fresh();
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    const line = generateClaudeMd('test', 'Test', 4042, false).split('\n').find(row => row.startsWith('4. **Need to remember'));
    expect(line).toBe('4. **Need to remember something?** Write to `.instar/MEMORY.md`. Start the note with the date (YYYY-MM-DD); if something is still open, say how to check it.');
    expect(getAgencyPrinciples('test').split('\n')).toContain(line);
    const patch = (c: string) => (migrator as unknown as { patchClaudeMdContent(c: string, r: Result): { content: string } })
      .patchClaudeMdContent(c, { upgraded: [], skipped: [], errors: [] }).content;
    for (const prior of [
      '4. **Need to remember something?** Write to `.instar/MEMORY.md`.',
      '4. **Need to remember something?** Write to `.instar/MEMORY.md` or create files in `.instar/`.',
    ]) {
      const updated = patch(prior + '\n' + prior + ' Local example.\n');
      expect(updated.split('\n')).toContain(line);
      expect(updated).toContain(prior + ' Local example.');
      expect(patch(updated)).toBe(updated);
    }
  });

  it('supplies the required fields and enough context to derive evidence', () => {
    const text = fs.readFileSync(file(fresh(), '.claude'), 'utf8');
    const { title, description } = JSON.parse(payload(text));
    expect(title).toMatch(/\S/);
    expect(title.length).toBeLessThanOrEqual(500);
    expect(description).toMatch(/\S/);
    expect(buildLearnEvidence({ context: title + '\n\n' + description }).evidence.length).toBeGreaterThan(0);
  });

  it('updates all three copies once and preserves custom text', () => {
    const root = fresh();
    const text = fs.readFileSync(file(root, '.claude'), 'utf8');
    const before = text.replace(payload(text), old.slice(4, -1)) + '\nMy notes';
    const copies = ['.instar', '.claude', '.agents'].map(dir => file(root, dir));
    for (const copy of copies) {
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      fs.writeFileSync(copy, before);
    }
    expect(run(root).errors).toEqual([]);
    for (const copy of copies) {
      const updated = fs.readFileSync(copy, 'utf8');
      expect(updated).not.toContain(old);
      expect(updated).toBe(text + '\nMy notes');
    }
    const custom = before.replace('insight', 'custom');
    fs.writeFileSync(copies[1], custom);
    expect(run(root).upgraded).toEqual([]);
    expect(fs.readFileSync(copies[1], 'utf8')).toBe(custom);
  });
});

describe('coherence audit on machines with different project paths', () => {
  const prior = '- Flag any bindings pointing to missing directories.';
  const removal = '- Fix what can be fixed automatically (e.g., refresh a stale map, remove broken bindings)';
  const check = (text: string) => {
    expect(text).toContain('ask the machine that owns the conversation');
    expect(text).toContain('Never remove a binding just because its path is missing on this machine.');
    expect(text).not.toContain('remove broken bindings');
  };

  it('installs report-only advice for locally missing directories', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-install-')); dirs.push(dir);
    installBuiltinSkills(path.join(dir, '.claude', 'skills'), 4042);
    for (const root of ['.instar', '.claude']) {
      check(fs.readFileSync(path.join(dir, root, 'skills', 'coherence-audit', 'SKILL.md'), 'utf8'));
    }
  });

  it('updates stock lines and matching stamps once while preserving custom advice', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-update-')); dirs.push(dir);
    const old = `---\nname: coherence-audit\n---\n${prior}\nLocal note.\n${removal}\n`;
    const files = ['.instar', '.claude', '.agents'].map(root => {
      const file = path.join(dir, root, 'skills', 'coherence-audit', 'SKILL.md');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, root === '.instar' ? old : stamp(old, skillBodyHash(old)!));
      return file;
    });
    expect(run(dir).errors).toEqual([]);
    const updated = files.map(f => fs.readFileSync(f, 'utf8'));
    for (const text of updated) {
      check(text);
      expect(text).toContain('Local note.');
    }
    for (const text of updated.slice(1)) expect(text).toContain(`x-instar-stamp: ${skillBodyHash(updated[0])}`);
    const custom = old.replace(prior, prior + ' Consult the owner.').replace(removal, 'Report only.');
    fs.writeFileSync(files[2], custom);
    expect(run(dir).upgraded).toEqual([]);
    expect(fs.readFileSync(files[2], 'utf8')).toBe(custom);
  });
});

describe('bundled skills', () => {
  for (const entry of APPROVAL_WHERE_REQUIRED_SKILL_TEXT) {
    it(`${entry.skill}: every new sentence present, no old one left`, () => {
      const bundled = fs.existsSync(path.join(REPO, 'skills', entry.skill, 'SKILL.md'))
        ? path.join(REPO, 'skills', entry.skill, 'SKILL.md')
        : path.join(REPO, '.claude', 'skills', entry.skill, 'SKILL.md');
      const text = fs.readFileSync(bundled, 'utf8');
      for (const c of entry.changes) {
        expect(text).toContain(c.next);
        expect(text).not.toContain(c.prior);
      }
    });
  }

  it('instar-dev no longer states the removed ruleset setting as in force', () => {
    const text = fs.readFileSync(path.join(REPO, 'skills', 'instar-dev', 'SKILL.md'), 'utf8');
    expect(text).not.toMatch(/in force on `JKHeadley\/instar` since 2026-08-22/);
    expect(text).toContain('read live, never remembered');
  });
});

describe('migrateApprovalWhereRequired', () => {
  function home(skill: string, opts: { canonical?: boolean; edit?: (s: string) => string } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-approval-text-')); dirs.push(dir);
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    let stock = priorText(skill);
    if (opts.edit) stock = opts.edit(stock);
    const hash = skillBodyHash(stock)!;
    const files = {
      canonical: path.join(dir, '.instar', 'skills', skill, 'SKILL.md'),
      claude: path.join(dir, '.claude', 'skills', skill, 'SKILL.md'),
      agents: path.join(dir, '.agents', 'skills', skill, 'SKILL.md'),
    };
    if (opts.canonical !== false) { fs.mkdirSync(path.dirname(files.canonical), { recursive: true }); fs.writeFileSync(files.canonical, stock); }
    for (const f of [files.claude, files.agents]) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, stamp(stock, hash)); }
    return { dir, files, hash };
  }

  for (const entry of APPROVAL_WHERE_REQUIRED_SKILL_TEXT) {
    it(`${entry.skill}: replaces the sentences everywhere and re-stamps in-sync renderings`, () => {
      const h = home(entry.skill);
      const r = run(h.dir);
      expect(r.errors).toEqual([]);
      const canonical = fs.readFileSync(h.files.canonical, 'utf8');
      const newHash = skillBodyHash(canonical)!;
      expect(newHash).not.toBe(h.hash);
      for (const f of [h.files.canonical, h.files.claude, h.files.agents]) {
        const text = fs.readFileSync(f, 'utf8');
        for (const c of entry.changes) { expect(text).toContain(c.next); expect(text).not.toContain(c.prior); }
      }
      for (const f of [h.files.claude, h.files.agents]) {
        const text = fs.readFileSync(f, 'utf8');
        expect(text).toContain(`x-instar-stamp: ${newHash}`);
        expect(skillBodyHash(text)).toBe(newHash);
      }
      // Idempotent: a second run changes nothing.
      const before = [h.files.canonical, h.files.claude, h.files.agents].map((f) => fs.readFileSync(f, 'utf8'));
      const again = run(h.dir);
      expect(again.upgraded).toEqual([]);
      expect([h.files.canonical, h.files.claude, h.files.agents].map((f) => fs.readFileSync(f, 'utf8'))).toEqual(before);
    });
  }

  it('keeps unrelated edits and reports a customized sentence instead of guessing', () => {
    const entry = APPROVAL_WHERE_REQUIRED_SKILL_TEXT.find((e) => e.skill === 'spec-converge')!;
    const customized = entry.changes[0].prior;
    const h = home('spec-converge', { edit: (s) => s.replace(customized, '2. Our own approval rule, written by this team.') + '\nA local note the agent added.\n' });
    const r = run(h.dir);
    const text = fs.readFileSync(h.files.claude, 'utf8');
    expect(text).toContain('2. Our own approval rule, written by this team.');
    expect(text).toContain('A local note the agent added.');
    for (const c of entry.changes.slice(1)) expect(text).toContain(c.next);
    expect(r.skipped.some((l) => l.includes('customized, 1 approval sentence'))).toBe(true);
  });

  it('a home with no canonical copy still has its renderings reworded, stamps untouched', () => {
    const h = home('instar-dev', { canonical: false });
    run(h.dir);
    const text = fs.readFileSync(h.files.claude, 'utf8');
    expect(text).toContain('read live, never remembered');
    expect(text).toContain(`x-instar-stamp: ${h.hash}`);
  });

  it('autonomous: a copy with the bounded-start wording gets the lasting yes once, and an own wording of the gate stays', () => {
    const entry = APPROVAL_WHERE_REQUIRED_SKILL_TEXT.find((e) => e.skill === 'autonomous')!;
    const [step, gate] = entry.changes.slice(-2);
    expect(gate.next).toContain('A lasting yes of the owner');
    const bundled = fs.readFileSync(path.join(REPO, '.claude/skills/autonomous/SKILL.md'), 'utf8');
    const installed = bundled.split(step.next).join(step.prior).split(gate.next).join(gate.prior);
    expect(installed).not.toContain('A lasting yes of the owner');
    const h = home('autonomous', { edit: () => installed });
    const updated = run(h.dir);
    expect(updated.errors).toEqual([]);
    expect(updated.skipped.filter((l) => l.includes('customized'))).toEqual([]);
    expect(fs.readFileSync(h.files.canonical, 'utf8')).toBe(bundled);
    for (const f of [h.files.claude, h.files.agents]) {
      const text = fs.readFileSync(f, 'utf8');
      expect(text).toContain(step.next);
      expect(text).toContain(gate.next);
      expect(text).toContain(`x-instar-stamp: ${skillBodyHash(bundled)}`);
    }
    expect(run(h.dir).upgraded).toEqual([]);

    const own = '\n**Here a person confirms every run, whoever asks for it.**\n';
    const custom = home('autonomous', { edit: () => installed.replace(gate.prior, own) });
    run(custom.dir);
    const kept = fs.readFileSync(custom.files.claude, 'utf8');
    expect(kept).toContain(own);
    expect(kept).not.toContain('A lasting yes of the owner');
  });

  it('autonomous updates a folded rendering description and its canonical stamp', () => {
    const entry = APPROVAL_WHERE_REQUIRED_SKILL_TEXT.find((e) => e.skill === 'autonomous')!;
    const h = home('autonomous');
    const canonicalBefore = fs.readFileSync(h.files.canonical, 'utf8');
    const oldHash = skillBodyHash(canonicalBefore)!;
    const folded = canonicalBefore.replace(
      'description: Enter autonomous development mode with STRUCTURAL enforcement. Uses a stop hook to prevent premature exit. Generates stop conditions and confirms with user before starting. Work independently for a specified duration with progress reporting.',
      'description: >-\n  Enter autonomous development mode with STRUCTURAL enforcement. Uses a stop hook to prevent premature exit. Generates stop conditions and confirms with user before starting.\n  Work independently for a specified duration with progress reporting.',
    );
    fs.writeFileSync(h.files.agents, stamp(folded, oldHash));
    const result = run(h.dir);
    expect(result.errors).toEqual([]);
    const canonicalAfter = fs.readFileSync(h.files.canonical, 'utf8');
    const renderingAfter = fs.readFileSync(h.files.agents, 'utf8');
    const front = (value: string) => yaml.load(value.match(/^---\r?\n([\s\S]*?)\r?\n---/)![1]) as { description: string };
    expect(front(canonicalAfter).description).toBe(front(renderingAfter).description);
    expect(renderingAfter).toContain(entry.changes[0].next);
    expect(renderingAfter).toContain(`x-instar-stamp: ${skillBodyHash(canonicalAfter)}`);
    for (const c of entry.changes.slice(1)) expect(renderingAfter).toContain(c.next.trim());
  });

  it('autonomous leaves an extended stock line untouched and is idempotent', () => {
    const entry = APPROVAL_WHERE_REQUIRED_SKILL_TEXT.find((e) => e.skill === 'autonomous')!;
    const h = home('autonomous', { edit: (s) => s.replace(entry.changes[1].prior, entry.changes[1].prior.trimEnd() + ' with a local safety note.\n') });
    const first = run(h.dir);
    const text = fs.readFileSync(h.files.canonical, 'utf8');
    expect(text).toContain('Wait for user confirmation** before activating the hook with a local safety note.');
    expect(text).toContain('Starts a direct, bounded request at once');
    const before = [h.files.canonical, h.files.claude, h.files.agents].map((f) => fs.readFileSync(f, 'utf8'));
    const second = run(h.dir);
    expect(second.upgraded).toEqual([]);
    expect([h.files.canonical, h.files.claude, h.files.agents].map((f) => fs.readFileSync(f, 'utf8'))).toEqual(before);
    expect(first.errors).toEqual([]);
  });

  it('applySkillSentenceChanges counts a sentence already in its new form as done', () => {
    const c = [{ prior: 'old words', next: 'new words' }];
    expect(applySkillSentenceChanges('x new words y', c)).toEqual({ text: 'x new words y', changed: 0, missing: [] });
    expect(applySkillSentenceChanges('x other y', c).missing).toHaveLength(1);
  });
});

describe('the PR-links core section', () => {
  it('the template emits exactly the migration body', () => {
    expect(generateClaudeMd('test', 'Test', 4042, false)).toContain(PR_LINK_REVIEW_SECTION_BODY);
  });

  it('a full-layout CLAUDE.md with the first version is reworded in place, once', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pr-link-v2-')); dirs.push(dir);
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(stateDir);
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4042, hasTelegram: false, projectName: 'test' });
    const patch = (c: string) => (migrator as unknown as { patchClaudeMdContent(c: string, r: Result): { content: string; patched: boolean } })
      .patchClaudeMdContent(c, { upgraded: [], skipped: [], errors: [] });
    const v1 = `# Agent\n\n## PR links ask for the review on GitHub too\n\n${PR_LINK_REVIEW_SECTION_BODY_V1}\n`;
    const once = patch(v1).content;
    expect(once).toContain(PR_LINK_REVIEW_SECTION_BODY);
    expect(once).not.toContain(PR_LINK_REVIEW_SECTION_BODY_V1);
    expect(once.split('## PR links ask for the review on GitHub too').length).toBe(2);
    expect(patch(once).content).toBe(once);
  });
});

describe('migrateApprovalWhereRequired — a user-edited rendering stays protected', () => {
  it('re-stamps to the new canonical hash even when the rendering body differs, so it still reads as a user edit', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-approval-useredit-')); dirs.push(dir);
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    const stock = priorText('instar-dev');
    const oldHash = skillBodyHash(stock)!;
    const canonical = path.join(dir, '.instar', 'skills', 'instar-dev', 'SKILL.md');
    const claude = path.join(dir, '.claude', 'skills', 'instar-dev', 'SKILL.md');
    fs.mkdirSync(path.dirname(canonical), { recursive: true }); fs.writeFileSync(canonical, stock);
    fs.mkdirSync(path.dirname(claude), { recursive: true });
    fs.writeFileSync(claude, stamp(stock + '\nThe user added this line.\n', oldHash));
    run(dir);
    const newHash = skillBodyHash(fs.readFileSync(canonical, 'utf8'))!;
    const text = fs.readFileSync(claude, 'utf8');
    expect(text).toContain('The user added this line.');
    expect(text).toContain(`x-instar-stamp: ${newHash}`);
    // Body differs from the stamp → the parity rule sees a user edit and refuses to re-render it.
    expect(skillBodyHash(text)).not.toBe(newHash);
  });
});
