/**
 * The soul.md service was shipped but never started: every address under /identity/soul answered 404.
 * An update must take instar's own instructions to call it away, and nothing else.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator, skillBodyHash, withoutSoulServiceCalls } from '../../src/core/PostUpdateMigrator.js';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { installBuiltinJobs } from '../../src/scheduler/InstallBuiltinJobs.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OLD_LINE = 'Self-authored identity — values, convictions, growth edges. Updated via `/reflect` or `PATCH /identity/soul`.';

/** Steps 4 to 6 of /reflect as shipped until now; port, headers and escaped fences differed between versions. */
function oldSteps(url: string, fence: string, auth: string[]): string {
  const patch = (data: string): string => [`${fence}bash`, `curl -s -X PATCH ${url}/identity/soul \\\\`,
    ...["-H 'Content-Type: application/json'", ...auth].map(h => `  ${h} \\\\`), `  -d '${data}'`, fence].join('\n');
  return `4. **Update soul.md** — For each section that needs updating:
${patch('{"section":"SECTION","operation":"append|replace","content":"YOUR_CONTENT","source":"reflect-skill"}')}

   Valid sections: core-values, growth-edge, convictions, open-questions, integrations, evolution-history

5. **Version it** — If you made meaningful changes, update the Evolution History:
${patch('{"section":"evolution-history","operation":"append","content":"| X.X | DATE | What changed |","source":"reflect-skill"}')}

6. **Check drift** — See how far you've come from your initial state:
${fence}bash
curl -s -H "Authorization: Bearer $AUTH" ${url}/identity/soul/drift
${fence}
`;
}

describe('the soul.md service is gone, the file stays', () => {
  let home: string;
  let shipped: string;
  const read = (file: string): string => fs.readFileSync(path.join(home, file), 'utf8');
  const write = (file: string, text: string): void => {
    fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    fs.writeFileSync(path.join(home, file), text);
  };
  const update = (): { upgraded: string[]; skipped: string[]; errors: string[] } => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const migrator = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4042, hasTelegram: false, projectName: 'soul-removed' });
    (migrator as unknown as { migrateSoulServiceRemoved(r: typeof result): void }).migrateSoulServiceRemoved(result);
    return result;
  };
  const oldSkill = (steps: string): string => {
    const start = shipped.indexOf('4. **Update soul.md**');
    return shipped.slice(0, start) + steps + shipped.slice(shipped.indexOf('\n## When to Use'));
  };

  beforeEach(() => {
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-soul-removed-')));
    installBuiltinSkills(path.join(home, 'fresh', '.claude', 'skills'), 4042);
    const file = ['.claude', '.instar'].map(r => path.join('fresh', r, 'skills', 'reflect', 'SKILL.md')).find(f => fs.existsSync(path.join(home, f)))!;
    shipped = read(file);
  });
  afterEach(() => SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/soul-service-removed.test.ts' }));

  it.each([
    ['the first version', 'http://localhost:4042', '```', []],
    ['the last version', 'http://localhost:${INSTAR_PORT:-4042}', '\\`\\`\\`', ['-H "Authorization: Bearer $AUTH"']],
  ])('brings %s of /reflect to the text that is shipped today', (_name, url, fence, auth) => {
    const sameFence = (text: string): string => text.replaceAll('\\`', '`');
    expect(sameFence(withoutSoulServiceCalls(oldSkill(oldSteps(url, fence, auth))))).toBe(sameFence(shipped));
  });

  it('updates all copies once, keeps their stamp true, and leaves soul.md as it is', () => {
    const old = oldSkill(oldSteps('http://localhost:${INSTAR_PORT:-4042}', '\\`\\`\\`', ['-H "Authorization: Bearer $AUTH"']));
    const stamped = old.replace('\n---\n', `\nx-instar-stamp: ${skillBodyHash(old)}\n---\n`);
    write('.instar/skills/reflect/SKILL.md', old);
    write('.claude/skills/reflect/SKILL.md', stamped);
    write('.agents/skills/reflect/SKILL.md', stamped);
    write('CLAUDE.md', `# Mine\n\n- soul.md — ${OLD_LINE}\n`);
    write('.instar/soul.md', '# Soul\n\nPATCH /identity/soul is only a word here.\n');
    write('.instar/state/soul-integrity.json', '{"hash":"kept"}');

    const result = update();
    expect(result.errors).toEqual([]);
    expect(result.upgraded).toHaveLength(4);
    for (const root of ['.instar', '.claude', '.agents']) expect(read(`${root}/skills/reflect/SKILL.md`)).not.toContain('identity/soul');
    const claude = read('.claude/skills/reflect/SKILL.md');
    expect(claude).toContain(`x-instar-stamp: ${skillBodyHash(claude)}`);
    expect(skillBodyHash(claude)).toBe(skillBodyHash(read('.instar/skills/reflect/SKILL.md')));
    expect(read('CLAUDE.md')).toContain('Updated via `/reflect`.');
    expect(read('.instar/soul.md')).toBe('# Soul\n\nPATCH /identity/soul is only a word here.\n');
    expect(read('.instar/state/soul-integrity.json')).toBe('{"hash":"kept"}');
    expect(update().upgraded).toEqual([]);
  });

  it('keeps steps that an agent wrote itself, and does not hide a local edit behind a new stamp', () => {
    const own = oldSkill('4. **Update soul.md** — my own way:\ncurl -s -X PATCH http://localhost:4042/identity/soul -d @mine.json\n');
    write('.claude/skills/reflect/SKILL.md', own);
    const payload = oldSteps('http://localhost:4042', '```', []).replace('YOUR_CONTENT', 'MY OWN WORDS').replace('/drift\n', '/drift | tee mine.txt\n');
    expect(withoutSoulServiceCalls(payload)).toContain('MY OWN WORDS');
    expect(withoutSoulServiceCalls(payload)).toContain('/drift | tee mine.txt');
    const edited = oldSkill(oldSteps('http://localhost:4042', '```', [])).replace('\n---\n', `\nx-instar-stamp: ${'a'.repeat(64)}\n---\n`);
    write('.agents/skills/reflect/SKILL.md', edited);
    update();
    expect(read('.claude/skills/reflect/SKILL.md')).toBe(own);
    expect(read('.agents/skills/reflect/SKILL.md')).toContain(`x-instar-stamp: ${'a'.repeat(64)}`);
    expect(read('.agents/skills/reflect/SKILL.md')).not.toContain('identity/soul');
  });

  it('an update replaces the old nightly review, which keeps its two useful checks', () => {
    write('.instar/config.json', '{"projectName":"soul-removed"}');
    write('.instar/jobs/instar/identity-review.md', '---\nname: Identity Review\n---\n1. **Check soul.md drift**: curl -s http://localhost:4042/identity/soul/drift\n');
    installBuiltinJobs({ agentStateDir: path.join(home, '.instar'), packageRoot: process.cwd(), port: 4042 });
    const job = read('.instar/jobs/instar/identity-review.md');
    expect(job).not.toContain('identity/soul');
    expect(job).toContain('1. **Check for identity-relevant learnings**');
    expect(job).toContain('2. **Check AGENT.md evolution**');
  });

  it('a new agent is not sent there', () => {
    expect(generateClaudeMd('soul-removed', 'Echo', 4042, false)).not.toContain('identity/soul');
    expect(shipped).not.toContain('identity/soul');
  });
});
