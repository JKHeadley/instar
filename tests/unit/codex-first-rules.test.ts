/** Codex reads only the first 32,768 bytes of AGENTS.md: the needed rules must stand whole before that. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ensureFrameworkIdentityFile } from '../../src/core/IdentityRenderer.js';
import { CHECK_BEFORE_CLAUDEMD_SECTION, PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CODEX_READ_LIMIT_BYTES = 32_768;
const CODEX_FIRST_RULES = [
  '## Operator handoff: minimum effort, verified authority',
  '### Outbound Message Gate',
  '## Agent-speed deadlines',
  '### External Operation Safety (Structural Guardrails)',
  '## Worktree Convention',
];
const RELAY = '## Telegram Relay (MANDATORY)';
const NEEDED = [RELAY, '## Clear replies (Codex)', ...CODEX_FIRST_RULES];
let dir: string;
const file = () => path.join(dir, 'AGENTS.md');
const read = () => fs.readFileSync(file(), 'utf-8');
const migrator = () => new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
const update = () => {
  const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
  (migrator() as unknown as { migrateFrameworkShadowCapabilities(r: typeof result): void }).migrateFrameworkShadowCapabilities(result);
  return result;
};
const complete = (): boolean => (migrator() as unknown as { completeNewCodexFile?(): boolean }).completeNewCodexFile?.() ?? false;
const render = () => ensureFrameworkIdentityFile(dir, 'codex-cli', { stateDir: path.join(dir, '.instar'), appendTelegramRelayBlock: true });

/** Names of needed sections that Codex would not read to their end. */
function cut(text: string): string[] {
  const lines = text.split('\n');
  return NEEDED.filter(heading => {
    const at = lines.findIndex(line => line.trimEnd() === heading);
    if (at < 0) return true;
    let end = at + 1;
    while (end < lines.length && !/^#{1,3} /.test(lines[end]!)) end++;
    return Buffer.byteLength(lines.slice(0, end).join('\n').trimEnd()) > CODEX_READ_LIMIT_BYTES;
  });
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-first-'));
  fs.mkdirSync(path.join(dir, '.instar'));
  fs.writeFileSync(path.join(dir, '.instar', 'AGENT.md'), '# Agent\n\nI help with the garden.\n');
});
afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/codex-first-rules.test.ts' }));

describe('needed rules inside the part of AGENTS.md that Codex reads', () => {
  it('puts the messaging reference within the Codex reading limit on creation and update only once', () => {
    render();
    const old = read();
    complete();
    const check = () => {
      expect(Buffer.from(read()).subarray(0, CODEX_READ_LIMIT_BYTES).toString()).toContain('.instar/reference/messaging.md');
      expect(read().split('.instar/reference/messaging.md')).toHaveLength(2);
      expect(read()).toContain('## Clear replies (Codex)\n\nBefore replying on Telegram or Slack,');
      expect(read().indexOf('# Agent')).toBeLessThan(read().indexOf('.instar/reference/messaging.md'));
    };
    check();
    fs.writeFileSync(file(), old);
    update();
    update();
    check();
    fs.writeFileSync(file(), old.replace('# Agent', '# Agent\n' + 'Ä long line.\n'.repeat(3000)));
    complete();
    expect(Buffer.from(read()).subarray(0, CODEX_READ_LIMIT_BYTES).toString()).toContain('.instar/reference/messaging.md');
  });

  it('has them in a file made at the first conversation, with no update after it', () => {
    render();
    expect(complete()).toBe(true);
    expect(cut(read())).toEqual([]);
    expect(read()).toContain('I help with the garden.');
    expect(complete()).toBe(false);
  });

  it('has them although a long identity file stands in the way', () => {
    fs.appendFileSync(path.join(dir, '.instar', 'AGENT.md'), 'Ä long line about the garden.\n'.repeat(1500));
    render();
    complete();
    expect(cut(read())).toEqual([]);
  });

  it('has them after an update that appends everything else, and a second update changes nothing', () => {
    render();
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), migrator().buildCanonicalClaudeMd({ registry: false }));
    fs.appendFileSync(file(), '\n## My own notes\n\nWater the beans on Friday.\n');
    update();
    const once = read();
    expect(Buffer.byteLength(once)).toBeGreaterThan(CODEX_READ_LIMIT_BYTES);
    expect(cut(once)).toEqual([]);
    expect(once).toContain('## My own notes\n\nWater the beans on Friday.\n');
    for (const heading of NEEDED) expect(once.split('\n').filter(line => line === heading), heading).toHaveLength(1);
    update();
    expect(read()).toBe(once);
  });

  /** An update of an agent that has every section already, so only the order can change. */
  const updateOf = (text: string): string => {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# Notes without any known section\n');
    fs.writeFileSync(file(), text);
    update();
    return read();
  };
  const rule = (heading: string) => `${heading}\n\nText of ${heading.slice(3)}.`;

  it('moves them in a file that has them behind the limit, and keeps every line', () => {
    const old = `<!--\n  AUTO-GENERATED\n-->\n\n# Agent\n\n${'Filler line.\n'.repeat(3000)}\n${NEEDED.map(rule).join('\n\n')}\n\n**Dashboard** stays where it was.\n\n## My own notes\n\nWater the beans.\n`;
    const next = updateOf(old);
    expect(cut(next)).toEqual([]);
    expect(next.startsWith('<!--\n  AUTO-GENERATED\n-->\n')).toBe(true);
    const left = next.split('\n');
    for (const line of old.split('\n')) {
      const at = left.indexOf(line);
      expect(at, line).toBeGreaterThanOrEqual(0);
      left.splice(at, 1);
    }
    expect(next).toContain('Filler line.\n\n**Dashboard** stays where it was.\n\n## My own notes\n\nWater the beans.\n');
  });

  it('leaves the order alone when it is right already', () => {
    const right = `# Agent\n\n${NEEDED.map(rule).join('\n\n')}\n\n## Notes\n\n${'Filler.\n'.repeat(6000)}`;
    // The one paragraph an update adds inside the message section is no change of the order.
    const ordered = updateOf(right).replace(`\n${CHECK_BEFORE_CLAUDEMD_SECTION}\n`, '');
    expect(ordered.startsWith(right.trimEnd())).toBe(true);
  });

  it('does not move a heading that stands there twice', () => {
    const twice = `# Agent\n${'Filler.\n'.repeat(6000)}\n${NEEDED.map(rule).join('\n\n')}\n\n${RELAY}\n\nA second one.\n`;
    const next = updateOf(twice);
    expect(cut(next)).toEqual([RELAY]);
    expect(next.split('\n').filter(line => line === RELAY)).toHaveLength(2);
  });

  it('does not add rules to a file somebody wrote by hand', () => {
    fs.writeFileSync(file(), '# My own file\n');
    expect(complete()).toBe(false);
    expect(read()).toBe('# My own file\n');
  });
});
