/**
 * The guides for agents say that a report stays on the machine: in a new installation, and after the
 * update of an existing one.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

const UNTRUE = /to the Instar maintainers automatically|to maintainers automatically|forwards upstream|forwarded upstream|AND forwarded to|relayed upstream automatically|automatically forwarded to|from you to Dawn|carries that context upstream|Every other agent gets the idea|helps every agent/i;
// As shipped before, word for word.
const ROUTE = 'This routes feedback to the Instar maintainers automatically. Valid types: `bug`, `feature`, `improvement`, `question`, `hallucination`.';
const CHANNEL = '**NEVER use `gh issue`, `gh api`, or GitHub CLI to file issues.** The feedback API is my channel. It stores a local receipt, forwards upstream, and tracks delivery. I can also:';
const CYCLE = '2. Feedback forwards upstream to Dawn';
const IDEA = '**The user should never have to know about this.** They ask you to build something. You build it. Then — silently, as part of your natural workflow — you notice its upstream value and submit feedback. The user gets their feature. Every other agent gets the idea. Dawn evaluates, builds, and dispatches. The tide rises.';
const DETECT = '**This is critical.** You are running on infrastructure (instar) that is actively evolving. When something breaks, feels wrong, or could be better — **you are the first line of detection.** Do not silently absorb errors. Do not work around bugs without reporting them. Every issue you surface helps every agent on the platform.';
const SKILL_HEAD = 'description: Submit feedback about bugs, features, or improvements to instar. Use when something is broken, missing, or could be better. Routes to maintainers automatically via the Rising Tide feedback loop.';
const SKILL_HOW = 'Your feedback is stored locally AND forwarded to the instar maintainers. When they fix the issue and publish an update, the built-in auto-updater detects it, applies it, and restarts the server — no manual intervention needed. One agent\'s bug report lifts all ships.';

describe('guides about reports', () => {
  let root = '';
  const folder = () => { root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reports-guides-'))); return root; };
  const migrator = () => new PostUpdateMigrator({ projectDir: root, stateDir: path.join(root, '.instar'), port: 4042, hasTelegram: false, projectName: 'fixture-agent' });
  const result = () => ({ upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] });
  afterEach(() => { if (root) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/reports-guides.test.ts' }); root = ''; });

  it('a new installation says it in its instructions and in both feedback skills', () => {
    installBuiltinSkills(path.join(folder(), '.claude/skills'), 4042);
    for (const text of [
      generateClaudeMd('fixture', 'Fixture', 4042, true),
      fs.readFileSync(path.join(root, '.claude/skills/feedback/SKILL.md'), 'utf8'),
      fs.readFileSync(path.join(process.cwd(), 'skills/instar-feedback/SKILL.md'), 'utf8'),
    ]) {
      expect(text).not.toMatch(UNTRUE);
      expect(text).toMatch(/not sent to the instar maintainers/i);
    }
  });

  it('adds the warning about message excerpts once to a guide already corrected for local reports', () => {
    folder();
    const previous = 'If the owner asks about the fault reports: they went to the people who build Instar. Agents sent them without asking. That has stopped, and the owner needs to do nothing. The newest reports are still in the list on this machine (`GET /feedback`; `forwarded: true` marks the ones that were sent).';
    const patch = (text: string) => (migrator() as unknown as { patchClaudeMdContent(t: string, r: unknown): { content: string } }).patchClaudeMdContent(text, result()).content;
    const once = patch(['# Agent', previous, previous + ' My note.'].join('\n'));
    const wording = 'Agents sent them without asking. Some of them could contain parts of messages.';
    expect(once.split(wording)).toHaveLength(2);
    expect(once).toContain(previous + ' My note.');
    expect(patch(once)).toBe(once);
    expect(patch(ROUTE)).toContain(wording);
    expect(generateClaudeMd('fixture', 'Fixture', 4042, true)).toContain(wording);
  });

  it('an update corrects untouched lines in the instructions, leaves an edited line alone, and changes nothing the second time', () => {
    folder();
    const own = `${ROUTE} My own addition.`;
    const patch = (text: string): string => (migrator() as unknown as { patchClaudeMdContent: (t: string, r: unknown) => { content: string } }).patchClaudeMdContent(text, result()).content;
    const once = patch(['# Agent', ROUTE, own, CHANNEL, CYCLE, IDEA, DETECT, 'Last line.'].join('\n'));
    const lines = once.split('\n');
    for (const line of [ROUTE, CHANNEL, CYCLE, IDEA, DETECT]) expect(lines).not.toContain(line);
    for (const line of [own, 'Last line.']) expect(lines).toContain(line);
    // What an owner asks next stands beside the corrected line, once.
    expect(lines.filter((line) => line.startsWith('If the owner asks about the fault reports:'))).toHaveLength(1);
    expect(once).toMatch(/not sent to the Instar maintainers/);
    expect(patch(once)).toBe(once);
  });

  it('an update adds to the lines of the version before that an owner can approve one report, once', () => {
    folder();
    const patch = (text: string): string => (migrator() as unknown as { patchClaudeMdContent: (t: string, r: unknown) => { content: string } }).patchClaudeMdContent(text, result()).content;
    const before = ['This keeps the report on this machine; it is not sent to the Instar maintainers. Valid types: `bug`, `feature`, `improvement`, `question`, `hallucination`.',
      'My own line: it is not sent to the Instar maintainers.'];
    const once = patch(['# Agent', ...before].join('\n'));
    expect(once.split('\n')).toContain(before[0].replace('maintainers.', 'maintainers unless the owner approves sending that one report.'));
    expect(once.split('\n')).toContain(before[1]);
    expect(patch(once)).toBe(once);
    expect(generateClaudeMd('fixture', 'Fixture', 4042, true)).toContain(before[0].replace('maintainers.', 'maintainers unless the owner approves sending that one report.'));
  });

  it('an update corrects the section about the feedback loop that an existing project was given, and leaves an edited line alone', () => {
    folder();
    const patch = (text: string): string => (migrator() as unknown as { patchClaudeMdContent: (t: string, r: unknown) => { content: string } }).patchClaudeMdContent(text, result()).content;
    const shipped = [
      'Instar has a built-in feedback loop. When something isn\'t working, your user can just tell you — "the email job keeps failing" or "I wish you could do X." You can route that feedback upstream, and when the fix lands, you detect the update automatically.',
      '- You route the feedback to the Instar maintainers with context',
      '**A rising tide lifts all ships** — every user\'s feedback improves the platform for everyone. Updates are applied automatically.',
    ];
    const own = `${shipped[1]}, always with a picture`;
    const lines = patch(['### The Feedback Loop', ...shipped, own].join('\n')).split('\n');
    for (const line of shipped) expect(lines).not.toContain(line);
    expect(lines).toContain('- You write the report with context; it stays on this machine and is not sent to the Instar maintainers unless the owner approves sending that one report');
    expect(lines).toContain('Updates are applied automatically.');
    expect(lines).toContain(own);
  });

  it('an update corrects the installed feedback skill in every place, keeps additions of the owner, and changes nothing the second time', () => {
    folder();
    const older = ['---', 'name: feedback', SKILL_HEAD, '---', '', '## How It Works', '', SKILL_HOW, '', 'Keep this addition.', ''].join('\n');
    const files = ['.instar', '.claude', '.agents'].map((r) => path.join(root, r, 'skills/feedback/SKILL.md'));
    for (const file of files) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, older); }
    const run = () => { const r = result(); (migrator() as unknown as { migrateFeedbackSkillReportsWords?: (r: unknown) => void }).migrateFeedbackSkillReportsWords?.(r); return r; };
    const first = run();
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toMatch(UNTRUE);
      expect(text).toContain('Keep this addition.');
    }
    expect(first).toMatchObject({ errors: [], upgraded: { length: 3 } });
    expect(run()).toMatchObject({ errors: [], upgraded: [] });
  });
});
