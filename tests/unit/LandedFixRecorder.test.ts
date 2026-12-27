// safe-git-allow: test file — fs.rmSync is per-test tmpdir cleanup only;
//   execFileSync builds a throwaway fixture repo in a temp dir.
/**
 * Unit tests for LandedFixRecorder: one failure-log record for every landed fix.
 *
 * Drives the real recorder against a real FailureLedger (in memory) and a real
 * fixture git repository in a temp dir. No network, no server, no launchctl.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FailureLedger } from '../../src/monitoring/FailureLedger.js';
import {
  LandedFixRecorder,
  LANDED_FIX_FILED_BY,
  LANDED_FIX_FIELD_CAP,
  buildLandedFix,
  classLine,
  firstSentence,
  parseCorrection,
  publicText,
} from '../../src/monitoring/LandedFixRecorder.js';

let template: string;
let tmp: string;
let repo: string;
let ledger: FailureLedger;

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
  GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@invalid.test',
  GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@invalid.test',
};

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf-8', env: GIT_ENV, stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Write files, commit them, return the commit oid. */
function commit(subject: string, body: string, files: Record<string, string> = {}): string {
  for (const [rel, text] of Object.entries(files)) {
    const abs = path.join(repo, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text);
  }
  git(['add', '-A']);
  git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '--allow-empty', '-q', '-m', subject, '-m', body || 'no body']);
  return git(['rev-parse', 'HEAD']).trim();
}

/** The recorder reading the fixture repo with real git. */
function recorder(over: Partial<ConstructorParameters<typeof LandedFixRecorder>[0]> = {}, errors: unknown[] = []) {
  return new LandedFixRecorder({
    ledger,
    cwd: repo,
    git: (args) => git(args),
    onError: (err) => { errors.push(err); },
    ...over,
  });
}

function landed() {
  return ledger.list({ source: 'bugfix-commit' }).filter((r) => r.filedBy === LANDED_FIX_FILED_BY);
}

const SIDE_EFFECTS_WITH_SEEN = `# Side-Effects Review — replies are not sent twice after a restart

**Version / slug:** \`reply-sent-mark\`

**Change class:** correction — corrects: observed: replies were sent twice after a restart — surface: reply delivery

## Summary of the change

The retry queue did not remember what it had already sent. It now keeps a sent mark.

- \`src/x.ts\`: writes the mark.

## Seen before

Searched: duplicate reply after restart (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-11-02 changes #4100 (reply sent twice); 2026-10-15 memory lesson_duplicate_reply.md (retry queue)
Differs: the mark is written before the send, not after

## 1. Over-block

Nothing new is refused.
`;

const SIDE_EFFECTS_NO_SEEN = `# Side-Effects Review — the status line shows the running pass

**Change class:** correction — corrects: observed: the status read showed the previous result beside the new tick time — surface: the reminder status

## Summary of the change

The status was built from two reads taken at different times.
`;

// Real git builds the repository with its first commit once; every case gets its own full copy.
beforeAll(() => {
  template = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-landed-fix-template-'));
  repo = template;
  git(['init', '-q', '-b', 'main']);
  git(['config', 'gc.auto', '0']); // no background process while the folder is copied
  commit('chore: first commit', '', { 'README.md': 'fixture\n' });
});

afterAll(() => {
  try { fs.rmSync(template, { recursive: true, force: true }); } catch { /* test cleanup */ } // safe-fs-allow
});

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-landed-fix-'));
  repo = path.join(tmp, 'repo');
  fs.cpSync(template, repo, { recursive: true });
  ledger = new FailureLedger({ dbPath: ':memory:', machineId: 'tb' });
});

afterEach(() => {
  ledger.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* test cleanup */ } // safe-fs-allow
});

describe('LandedFixRecorder pure helpers', () => {
  it('reads the class line in its three written forms', () => {
    expect(classLine('**Change class:** correction — corrects: observed: a — surface: b')).toMatch(/^correction/);
    expect(classLine('Change class: capability — ladder: not applicable: x')).toMatch(/^capability/);
    expect(classLine('fix: x\n\nChange-Class: correction — corrects: CMT-1 — surface: s\nChange-Class-Rule: none')).toMatch(/^correction/);
    expect(classLine('Change-Class-Rule: group promotion')).toBe('');
  });

  it('splits a correction line into observed words and surface; an id is not observed words', () => {
    expect(parseCorrection('correction — corrects: observed: it broke — surface: the page'))
      .toEqual({ observed: 'it broke', surface: 'the page' });
    expect(parseCorrection('correction — corrects: CMT-2842 — surface: Slack stays connected'))
      .toEqual({ observed: '', surface: 'Slack stays connected' });
  });

  it('takes the first sentence of the first prose paragraph', () => {
    expect(firstSentence('- a bullet\n\nThe cause was X. Then more.')).toBe('The cause was X.');
  });

  it('publicText removes home paths, emails, session names, message ids and topic numbers', () => {
    const out = publicText('see /Users/someone/private/notes.txt from person@example.com in echo-some-session-name, Chief ab12cd34, topic 4242, telegram:-100123');
    expect(out).not.toContain('/Users/');
    expect(out).not.toContain('example.com');
    expect(out).not.toMatch(/echo-some/);
    expect(out).not.toContain('ab12cd34');
    expect(out).not.toContain('4242');
    expect(out).not.toContain('100123');
    expect(out).toContain('notes.txt');
  });

  it('buildLandedFix returns null for a non-correction and for a correction with no problem words', () => {
    const c = { oid: 'a'.repeat(40), subject: 'feat: x (#12)', date: '2026-12-01T00:00:00Z', body: '' };
    expect(buildLandedFix({ commit: c, slug: 's', sideEffects: '**Change class:** capability — ladder: not applicable: x' })).toBeNull();
    expect(buildLandedFix({ commit: c, slug: 's', sideEffects: '**Change class:** correction' })).toBeNull();
  });
});

describe('LandedFixRecorder.tick against a fixture repository', () => {
  it('a correction with a Seen before section gives one resolved record with all four lines and the earlier records', async () => {
    const oid = commit('fix(replies): keep a sent mark (#4321)', 'Change-Class: none', {
      'upgrades/side-effects/reply-sent-mark.md': SIDE_EFFECTS_WITH_SEEN,
      'src/x.ts': 'export const x = 1;\n',
    });
    expect(await recorder().tick()).toBe(1);
    const recs = landed();
    expect(recs).toHaveLength(1);
    const r = recs[0];
    expect(r.summary).toBe('duplicate reply after restart');
    expect(r.status).toBe('resolved');
    expect(r.severity).toBe('low');
    expect(r.category).toBe('unknown');
    expect(r.source).toBe('bugfix-commit');
    expect(r.attribution).toBe('inferred');
    expect(r.causeCommitOid).toBeUndefined();
    expect(r.prNumber).toBe(4321);
    expect(r.dedupeKey).toBe(`bugfix-commit:${oid}:reply-sent-mark`);
    const lines = r.detail.redacted.split('\n');
    expect(lines[0]).toBe('problem: replies were sent twice after a restart');
    expect(lines[1]).toBe('cause: The retry queue did not remember what it had already sent.');
    expect(lines[2]).toBe('fix: fix(replies): keep a sent mark. Differs: the mark is written before the send, not after');
    expect(lines[3]).toMatch(new RegExp(`^change: #4321, ${oid.slice(0, 10)}, \\d{4}-\\d{2}-\\d{2}$`));
    expect(lines[4]).toMatch(/^earlier: 2026-11-02 changes #4100 \(reply sent twice\); 2026-10-15/);
    expect(r.detail.full).toBe(r.detail.redacted);
  });

  it('a correction without the section falls back to the corrects text', async () => {
    commit('fix(status): one read for the status line (#4400)', 'Change-Class: none', {
      'upgrades/side-effects/status-one-read.md': SIDE_EFFECTS_NO_SEEN,
    });
    expect(await recorder().tick()).toBe(1);
    const r = landed()[0];
    expect(r.summary).toBe('the status read showed the previous result beside the new tick time');
    expect(r.detail.redacted).toContain('problem: the status read showed the previous result beside the new tick time');
    expect(r.detail.redacted).toContain('cause: The status was built from two reads taken at different times.');
    expect(r.detail.redacted).not.toContain('earlier:');
  });

  it('a correction declared only in the commit message gives one record', async () => {
    const oid = commit('fix(slack): reconnect after a poor link (#4500)',
      'Change-Class: correction — corrects: observed: Slack stayed disconnected after a poor link at restart — surface: Slack connection\nChange-Class-Rule: none');
    expect(await recorder().tick()).toBe(1);
    const r = landed()[0];
    expect(r.dedupeKey).toBe(`bugfix-commit:${oid}`);
    expect(r.summary).toBe('Slack stayed disconnected after a poor link at restart');
    expect(r.detail.redacted).toContain('cause: not stated');
    expect(r.detail.redacted).toContain('fix: fix(slack): reconnect after a poor link');
  });

  it('uses the decision record cause notes when the commit carries them', async () => {
    commit('fix(replies): keep a sent mark (#4321)', 'Change-Class: none', {
      'upgrades/side-effects/reply-sent-mark.md': SIDE_EFFECTS_WITH_SEEN,
      '.instar/instar-dev-decisions/2026-12-01T00-00-00-000Z-reply-sent-mark.json':
        JSON.stringify({ slug: 'reply-sent-mark', causalAutopsy: { origin: 'latent', notes: 'The queue kept its sent state only in memory.' } }),
    });
    await recorder().tick();
    expect(landed()[0].detail.redacted).toContain('cause: The queue kept its sent state only in memory.');
  });

  it('a capability or no-behaviour-change commit gives no record', async () => {
    commit('feat: a new thing (#4600)', 'Change-Class: capability — ladder: not applicable: x', {
      'upgrades/side-effects/new-thing.md': '# x\n\n**Change class:** capability — ladder: not applicable: a reason\n\n## Summary of the change\n\nAdds a thing.\n',
    });
    commit('docs: wording (#4601)', 'Change-Class: no-behaviour-change — wording only', {
      'upgrades/side-effects/wording.md': '# x\n\n**Change class:** no-behaviour-change — wording only\n',
    });
    commit('chore: nothing declared', 'Change-Class: none');
    expect(await recorder().tick()).toBe(0);
    expect(landed()).toHaveLength(0);
  });

  it('a commit that lands two fixes gives two records', async () => {
    commit('fix: two members (group 1 to 2) (#4700)', 'Change-Class: none', {
      'upgrades/side-effects/reply-sent-mark.md': SIDE_EFFECTS_WITH_SEEN,
      'upgrades/side-effects/status-one-read.md': SIDE_EFFECTS_NO_SEEN,
    });
    expect(await recorder().tick()).toBe(2);
    expect(landed().map((r) => r.summary).sort()).toEqual([
      'duplicate reply after restart',
      'the status read showed the previous result beside the new tick time',
    ]);
  });

  it('a re-scan gives no duplicate, in the same recorder and in a new one', async () => {
    commit('fix(replies): keep a sent mark (#4321)', 'Change-Class: none', {
      'upgrades/side-effects/reply-sent-mark.md': SIDE_EFFECTS_WITH_SEEN,
    });
    const first = recorder();
    expect(await first.tick()).toBe(1);
    expect(await first.tick()).toBe(0);
    expect(await recorder().tick()).toBe(0);
    const recs = landed();
    expect(recs).toHaveLength(1);
    expect(recs[0].occurrenceCount).toBe(1);
  });

  it('removes a home path, an email, a session name and a hex message id from the record', async () => {
    commit('fix(notes): stop the leak (#4800)', 'Change-Class: none', {
      'upgrades/side-effects/leaky.md': `# x

**Change class:** correction — corrects: observed: the file /Users/someone/private/notes.txt was mailed to person@example.com by echo-some-session-name after Chief ab12cd34 in topic 4242 — surface: notes

## Summary of the change

Stewardship 9f8e7d6c asked for it from /home/other/work/plan.md and owner@example.org agreed.

## Seen before

Searched: notes mailed from /Users/someone/private/notes.txt by echo-other-session
Found: 2026-12-01 memory /Users/someone/.config/memory/lesson_leak.md (person@example.com, Chief ab12cd34)
Differs: nothing private is read, per echo-some-session-name
`,
    });
    expect(await recorder().tick()).toBe(1);
    const r = landed()[0];
    expect(r.detail.full).toBe(r.detail.redacted);
    // Every written line except `change:`, which holds only the number, the commit and the date.
    const all = [r.summary, ...r.detail.redacted.split('\n').filter((l) => !l.startsWith('change: '))].join('\n');
    expect(all).not.toContain('/Users/');
    expect(all).not.toContain('/home/');
    expect(all).not.toContain('example.com');
    expect(all).not.toContain('example.org');
    expect(all).not.toMatch(/echo-[a-z]/);
    expect(all).not.toContain('ab12cd34');
    expect(all).not.toContain('9f8e7d6c');
    expect(all).not.toContain('4242');
    // The record still says something useful.
    expect(r.detail.redacted).toMatch(/^problem: the file notes\.txt was mailed/);
  });

  it('caps every field at the field cap', async () => {
    const long = 'word '.repeat(200).trim();
    commit('fix: long text (#4900)', 'Change-Class: none', {
      'upgrades/side-effects/long.md': `# x\n\n**Change class:** correction — corrects: observed: ${long} — surface: s\n\n## Summary of the change\n\n${long}\n`,
    });
    await recorder().tick();
    const r = landed()[0];
    expect(r.summary.length).toBeLessThanOrEqual(LANDED_FIX_FIELD_CAP);
    for (const line of r.detail.redacted.split('\n')) {
      expect(line.replace(/^[a-z]+: /, '').length).toBeLessThanOrEqual(LANDED_FIX_FIELD_CAP);
    }
  });

  it('malformed text writes nothing, does not throw, and is logged once', async () => {
    commit('fix: empty class line (#5000)', 'Change-Class: none', {
      'upgrades/side-effects/empty.md': '# x\n\n**Change class:** correction\n',
    });
    const errors: unknown[] = [];
    const rec = recorder({}, errors);
    await expect(rec.tick()).resolves.toBe(0);
    await expect(rec.tick()).resolves.toBe(0);
    expect(landed()).toHaveLength(0);
    expect(errors).toHaveLength(1);
  });

  it('a failing git read writes nothing and does not throw', async () => {
    const errors: unknown[] = [];
    const rec = recorder({ git: () => { throw new Error('git is unavailable'); } }, errors);
    await expect(rec.tick()).resolves.toBe(0);
    expect(landed()).toHaveLength(0);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('leaves existing records untouched', async () => {
    const before = ledger.open({
      filedBy: 'source:ci', source: 'ci', severity: 'medium', summary: 'CI Publish to npm failure',
      detail: { redacted: 'r', full: 'f' }, category: 'build-failure', attribution: 'inferred',
    })!;
    commit('fix(replies): keep a sent mark (#4321)', 'Change-Class: none', {
      'upgrades/side-effects/reply-sent-mark.md': SIDE_EFFECTS_WITH_SEEN,
    });
    await recorder().tick();
    const after = ledger.get(before.id)!;
    expect(after.version).toBe(before.version);
    expect(after.status).toBe(before.status);
    expect(after.occurrenceCount).toBe(before.occurrenceCount);
    expect(after.summary).toBe(before.summary);
  });

  it('stops at the per-pass limit and picks the rest up next pass', async () => {
    commit('fix: a (#1)', 'Change-Class: correction — corrects: observed: first thing broke — surface: a');
    commit('fix: b (#2)', 'Change-Class: correction — corrects: observed: second thing broke — surface: b');
    commit('fix: c (#3)', 'Change-Class: correction — corrects: observed: third thing broke — surface: c');
    const rec = recorder({ maxRecordsPerTick: 2 });
    expect(await rec.tick()).toBe(2);
    expect(await rec.tick()).toBe(1);
    expect(await rec.tick()).toBe(0);
    expect(landed()).toHaveLength(3);
  });

  it('the default git path (SafeGitExecutor) reads a repository with no fetched main', async () => {
    commit('fix(replies): keep a sent mark (#4321)', 'Change-Class: none', {
      'upgrades/side-effects/reply-sent-mark.md': SIDE_EFFECTS_WITH_SEEN,
    });
    const errors: unknown[] = [];
    const rec = new LandedFixRecorder({ ledger, cwd: repo, onError: (e) => { errors.push(e); } });
    expect(await rec.tick()).toBe(1);
    expect(errors).toEqual([]);
  });

  it('does nothing when this machine does not hold the lease', async () => {
    commit('fix: a (#1)', 'Change-Class: correction — corrects: observed: first thing broke — surface: a');
    expect(await recorder({ isLeaseHolder: () => false }).tick()).toBe(0);
    expect(landed()).toHaveLength(0);
  });
});

describe('FailureLedger caller-supplied dedupe key', () => {
  it('keeps two records with no cause commit apart, and folds a repeat of the same key', () => {
    const base = {
      filedBy: LANDED_FIX_FILED_BY, source: 'bugfix-commit' as const, severity: 'low' as const,
      detail: { redacted: 'r', full: 'r' }, attribution: 'inferred' as const,
    };
    const a = ledger.open({ ...base, summary: 'a', dedupeKey: 'bugfix-commit:aaa' })!;
    const b = ledger.open({ ...base, summary: 'b', dedupeKey: 'bugfix-commit:bbb' })!;
    const again = ledger.open({ ...base, summary: 'a', dedupeKey: 'bugfix-commit:aaa' })!;
    expect(a.id).not.toBe(b.id);
    expect(again.id).toBe(a.id);
    expect(again.occurrenceCount).toBe(2);
    // Without a supplied key the derived key is unchanged.
    const derived = ledger.open({ ...base, summary: 'c' })!;
    expect(derived.dedupeKey).toBe('bugfix-commit:null:unknown');
  });
});
