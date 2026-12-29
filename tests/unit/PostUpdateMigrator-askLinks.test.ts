/**
 * "Every ask carries its links." — Agent Proposes, Operator Approves named clause
 * (ratified 2026-11-11, topic 141868). Agent Awareness + Migration Parity: the
 * template emits the line once, right before the surface-referral paragraph;
 * migrateClaudeMd inserts it once for existing agents, is idempotent, and
 * converges a hand-added variant on the canonical text; the framework shadow
 * marker list carries it.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  PostUpdateMigrator,
  ASK_LINKS_CLAUDEMD_SECTION,
  ASK_LINKS_CLAUDEMD_MARKER,
  SURFACE_REFERRAL_CLAUDEMD_SECTION,
  migrateAskLinksParagraph,
  CHECK_BEFORE_CLAUDEMD_SECTION,
} from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { MESSAGING_GUIDE } from '../../src/scaffold/messagingGuide.js';
import { CODEX_READ_LIMIT_BYTES } from '../../src/core/codexFirstRules.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ANSWER_PEOPLE } from '../../src/messaging/shared/answerPeople.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };

const CANONICAL = '**Every ask carries its links.** When a message needs the operator to review, approve or decide, end it with a short *What I need from you* section: one line per ask in plain words, a working link to each item (check it opens first; a private view for private content), and the exact reply that settles it. An authority grant links to its Approve/Decline page instead of a reply. **One question per message, with its answers as buttons:** in Telegram, a section that ends with *Reply "yes, order it" or "no"* gets those answers as buttons under the message by itself, and a tap reaches me as that typed answer. Or I name 1 to 4 answers with `--answer` before the topic id; for a step at a device: `--answer Done --answer "Not now"`. A question that needs the owner\'s own words, such as a time or a name, gets no buttons. A tap is a typed yes and no more: what needs Face ID or the PIN still does.';

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function newMigrator(projectDir: string, hasTelegram = false): PostUpdateMigrator {
  return new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port: 4042,
    hasTelegram,
    projectName: 'test',
  });
}

function migrateClaudeMd(projectDir: string): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (newMigrator(projectDir) as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}

describe('Every ask carries its links — CLAUDE.md line', () => {
  let projectDir: string;
  let claudeMdPath: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ask-links-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, {
      recursive: true,
      force: true,
      operation: 'tests/unit/PostUpdateMigrator-askLinks.test.ts:cleanup',
    });
  });

  it('the constant is the ratified wording', () => {
    expect(ASK_LINKS_CLAUDEMD_SECTION).toBe(CANONICAL);
    expect(ASK_LINKS_CLAUDEMD_SECTION.startsWith(ASK_LINKS_CLAUDEMD_MARKER)).toBe(true);
  });

  it('the template carries the line exactly once, right before the surface-referral paragraph', () => {
    const md = generateClaudeMd('test', 'Test', 4040, false);
    expect(count(md, CANONICAL)).toBe(1);
    expect(md).toContain(`${CANONICAL}\n\n${SURFACE_REFERRAL_CLAUDEMD_SECTION}`);
  });

  it('a freshly scaffolded agent is a no-op for this migration', () => {
    fs.writeFileSync(claudeMdPath, generateClaudeMd('test', 'Test', 4042, false));
    const result = migrateClaudeMd(projectDir);
    expect(result.upgraded.some(u => u.includes('Every ask carries its links'))).toBe(false);
    expect(count(fs.readFileSync(claudeMdPath, 'utf-8'), CANONICAL)).toBe(1);
  });

  it('inserts the line once for an existing agent, before the surface-referral paragraph', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nMy existing CLAUDE.md.\n');
    const result = migrateClaudeMd(projectDir);
    expect(result.errors).toEqual([]);
    expect(result.upgraded).toContain('CLAUDE.md: added "Every ask carries its links"');
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(count(after, CANONICAL)).toBe(1);
    expect(after.indexOf(CANONICAL)).toBeLessThan(after.indexOf(SURFACE_REFERRAL_CLAUDEMD_SECTION));
  });

  it('is idempotent on re-run', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n');
    migrateClaudeMd(projectDir);
    const first = fs.readFileSync(claudeMdPath, 'utf-8');
    const second = migrateClaudeMd(projectDir);
    expect(fs.readFileSync(claudeMdPath, 'utf-8')).toBe(first);
    expect(second.upgraded.some(u => u.includes('Every ask carries its links'))).toBe(false);
    expect(count(first, CANONICAL)).toBe(1);
  });

  it('replaces a hand-added variant with the canonical text, keeping its neighbours', () => {
    fs.writeFileSync(
      claudeMdPath,
      '# CLAUDE.md\n\nBefore paragraph.\n\n**Every ask carries its links** — always link what you want reviewed.\nSecond line of the old variant.\n\nAfter paragraph.\n',
    );
    const result = migrateClaudeMd(projectDir);
    expect(result.upgraded).toContain('CLAUDE.md: replaced a variant of "Every ask carries its links" with the canonical line');
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(count(after, CANONICAL)).toBe(1);
    expect(after).not.toContain('always link what you want reviewed');
    expect(after).not.toContain('Second line of the old variant');
    expect(after).toContain(`Before paragraph.\n\n${CANONICAL}\n\nAfter paragraph.`);
    // and converged: a second run changes nothing
    const again = migrateClaudeMd(projectDir);
    expect(again.upgraded.some(u => u.includes('Every ask carries its links'))).toBe(false);
  });

  it('a variant directly followed by a heading does not swallow the heading', () => {
    const out = migrateAskLinksParagraph('**Every ask carries its links.** old text\n### Next Section\nbody\n');
    expect(out.replaced).toBe(true);
    expect(out.content).toBe(`${CANONICAL}\n### Next Section\nbody\n`);
  });

  it('appending to a file with no final newline still starts a new paragraph', () => {
    const out = migrateAskLinksParagraph('# CLAUDE.md\n\nLast paragraph');
    expect(out.content).toBe(`# CLAUDE.md\n\nLast paragraph\n\n${CANONICAL}\n`);
  });

  it('the framework shadow marker list includes the line', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/core/PostUpdateMigrator.ts'), 'utf-8');
    const start = src.indexOf('private migrateFrameworkShadowCapabilities(');
    expect(start).toBeGreaterThan(-1);
    const markersAt = src.indexOf('const markers = [', start);
    const markersEnd = src.indexOf('];', markersAt);
    const markerBlock = src.slice(markersAt, markersEnd);
    expect(markerBlock).toContain("'**Every ask carries its links.**'");
    expect(markerBlock.indexOf("'**Every ask carries its links.**'")).toBeGreaterThan(
      markerBlock.indexOf("'**Sending the operator to a page: link, words, and look first'"),
    );
  });

  it('every agent reads once: check before sending, no row of corrections, honest when asked', () => {
    const lead = '**Check before you send; no torrent of corrections.**';
    const fresh = generateClaudeMd('test', 'Test', 4042, false);
    expect(count(fresh, lead)).toBe(1);
    expect(fresh).toContain(CHECK_BEFORE_CLAUDEMD_SECTION);
    for (const words of ['BEFORE I send it', 'I send no correction', 'EXTREMELY CRITICAL', 'Asked directly, I answer honestly at once, the error included']) {
      expect(CHECK_BEFORE_CLAUDEMD_SECTION, words).toContain(words);
    }
    // The pointer leads to the five points.
    expect(MESSAGING_GUIDE).toMatch(/\n\*\*Corrections\*\* [\s\S]*\n1\. [\s\S]*\n5\. /);
    expect(MESSAGING_GUIDE).toContain('still open is corrected in its place before they answer');
    expect(MESSAGING_GUIDE).toContain('do not act on such an approval until they know');

    // Existing agents: without the paragraph, with a text of their own that begins alike, and with an older line of ours.
    const own = '**Check before you send** the invoice: is the sum right?\nAsk the shop.';
    for (const old of ['# CLAUDE.md\n\nMy own notes.\n', `# CLAUDE.md\n\nMy own notes.\n\n${own}\n`, `# CLAUDE.md\n\nMy own notes.\n\n${lead} Older words.\nTheir second line.\n\nMore notes.\n`]) {
      fs.writeFileSync(claudeMdPath, old);
      expect(migrateClaudeMd(projectDir).errors).toEqual([]);
      const after = fs.readFileSync(claudeMdPath, 'utf-8');
      expect(count(after, CHECK_BEFORE_CLAUDEMD_SECTION)).toBe(1);
      expect(count(after, lead)).toBe(1);
      expect(after).not.toContain('Older words.');
      expect(after).toContain('My own notes.');
      for (const kept of [own, 'Their second line.', 'More notes.']) if (old.includes(kept)) expect(after).toContain(kept);
      migrateClaudeMd(projectDir);
      expect(fs.readFileSync(claudeMdPath, 'utf-8')).toBe(after);
    }
  });

  it('an agent of another framework gets the paragraph once, and Codex inside the part it reads', () => {
    const fresh = generateClaudeMd('test', 'Test', 4042, false);
    fs.writeFileSync(claudeMdPath, fresh);
    const run = () => {
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      (newMigrator(projectDir) as unknown as { migrateFrameworkShadowCapabilities(r: MigrationResult): void }).migrateFrameworkShadowCapabilities(result);
      expect(result.errors).toEqual([]);
    };
    const gate = '### Outbound Message Gate\n\nMessages pass a check before they send.\n';
    const notes = 'My own notes.\n';
    for (const old of [`# Agent\n\n${notes}`, `# Agent\n\n${notes}\n${gate}\n## Later\n\nMore notes.\n`]) {
      for (const text of [old, old.replace(/\n/g, '\r\n')]) {
        for (const name of ['AGENTS.md', 'GEMINI.md']) fs.writeFileSync(path.join(projectDir, name), text);
        run();
        const read = () => ['AGENTS.md', 'GEMINI.md'].map(name => fs.readFileSync(path.join(projectDir, name), 'utf-8'));
        const [codex, gemini] = read();
        for (const after of [codex, gemini]) {
          expect(count(after, CHECK_BEFORE_CLAUDEMD_SECTION)).toBe(1);
          expect(after).toContain('My own notes.');
        }
        expect(Buffer.byteLength(codex.slice(0, codex.indexOf(CHECK_BEFORE_CLAUDEMD_SECTION) + CHECK_BEFORE_CLAUDEMD_SECTION.length))).toBeLessThanOrEqual(CODEX_READ_LIMIT_BYTES);
        run();
        expect(read()).toEqual([codex, gemini]);
      }
    }
  });

  it('an update gives existing instructions the words on whom to answer, above and below our part, and once', () => {
    const old = 'After responding, you MUST run this exact bash command to send the user your reply — without it, the user only sees sentinel messages and thinks you ignored them:';
    const section = `## Telegram Relay (MANDATORY)\n\nMessages arrive with a prefix. ${old}\n\n\`\`\`bash\ntelegram-reply.sh N\n\`\`\`\n`;
    const own = 'My own notes. After responding, I water the plants.\n';
    const files = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'].map(name => path.join(projectDir, name));
    const read = () => files.map(file => fs.readFileSync(file, 'utf-8'));
    const update = () => {
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      const migrator = newMigrator(projectDir) as unknown as Record<'migrateClaudeMd' | 'migrateFrameworkShadowCapabilities' | 'migrateClaudeMdReferenceLayout', (r: MigrationResult) => void>;
      migrator.migrateClaudeMd(result); migrator.migrateFrameworkShadowCapabilities(result); migrator.migrateClaudeMdReferenceLayout(result);
      expect(result.errors).toEqual([]);
    };
    for (const file of files) fs.writeFileSync(file, `# Agent\n\n${own}\n${section}`);
    update();
    // The owner's part of CLAUDE.md now stands below ours: an old copy that lands there is renewed too.
    fs.appendFileSync(files[0], `\n${section}`);
    update();
    const after = read();
    for (const text of after) {
      expect(text).not.toContain(old);
      expect(text).toContain(ANSWER_PEOPLE);
      expect(text).toContain('My own notes. After responding, I water the plants.');
    }
    update();
    expect(read()).toEqual(after);
  });

  it('old instructions without a word on photos get that note above the answer, whichever heading stands there', () => {
    for (const heading of ['**Response relay:** After completing your work, relay your response back:', '**Response relay:** My own words.']) {
      fs.writeFileSync(claudeMdPath, `# Agent\n\n## Telegram Relay\n\nMessages arrive with a prefix.\n\n**IMMEDIATE ACKNOWLEDGMENT (MANDATORY):** First a short word.\n\n${heading}\n`);
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      (newMigrator(projectDir, true) as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
      const text = fs.readFileSync(claudeMdPath, 'utf-8');
      const note = text.indexOf('- **Photo**: `[telegram:N] [image:');
      expect(note).toBeGreaterThan(0);
      expect(note).toBeLessThan(text.search(/\*\*(?:Your answer|Response relay):\*\*/));
    }
  });
});
