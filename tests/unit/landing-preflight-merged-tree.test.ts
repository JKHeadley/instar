/**
 * The merged-tree rules of scripts/landing-preflight.mjs: the Stage-B certified-set code check and
 * the fixed-wait ratchet, judged on head + current base before a full run is booked.
 *
 * Each rule is tested on its own inputs (the other rule's inputs are absent or hostile), on both
 * sides of each decision: unchanged, a legitimate change, a stale head, and a read that fails.
 * Only a proven mismatch refuses; a read that fails is "unknown" (COULD NOT RUN), never a refusal.
 *
 * This file is itself ratcheted: every fixture wait below is assembled from parts, so its own
 * source holds no fixed wait (the last test checks that).
 */
import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { fingerprintOf } from '../../scripts/lib/stage-b-closure.mjs';
import { countFixedWaits } from '../../scripts/lib/fixed-wait-count.mjs';
import {
  TreeReadError, fixedWaitMergedTreeVerdict, gitTreeReader, parseLsTreeLine, stageBMergedTreeVerdict,
} from '../../scripts/lib/merged-tree-checks.mjs';
import { mergedTreeRow } from '../../scripts/landing-preflight.mjs';

// Fixture waits, assembled so this file's own text never contains one.
const SLEEP = ['sl', 'eep'].join('');
const TIMER = ['set', 'Timeout'].join('');
const sleepLine = (ms: number) => `  await ${SLEEP}(${ms});`;
// The line #3536 (head 372f124a) adds to tests/e2e/recommended-services-alive.test.ts, verbatim once assembled.
const PR3536_LINE = `    await new Promise((r) => ${TIMER}(r, 50));`;
const timerLine = (ms: number) => `    await new Promise((r) => ${TIMER}(r, ${ms}));`;

type Files = Record<string, string>;
type Modes = Record<string, string>;

/** An in-memory tree reader with the same contract as gitTreeReader (modes default to regular files). */
function memReader(files: Files, unreadable: string[] = [], modes: Modes = {}) {
  const oid = (rel: string) => crypto.createHash('sha1').update(rel).digest('hex');
  const fail = (rel: string) => { if (unreadable.includes(rel)) throw new TreeReadError(`read failed: ${rel}`); };
  const mode = (rel: string) => modes[rel] ?? '100644';
  const regular = (rel: string) => mode(rel) === '100644' || mode(rel) === '100755';
  return {
    exists: (rel: string) => {
      fail(rel);
      if (!(rel in files)) return false;
      if (!regular(rel)) throw new TreeReadError(`not a regular file: ${rel}`);
      return true;
    },
    read: (rel: string) => { fail(rel); if (!(rel in files) || !regular(rel)) throw new TreeReadError(`not a regular file: ${rel}`); return Buffer.from(files[rel]); },
    list: (dir: string) => Object.keys(files).filter((r) => r.startsWith(`${dir}/`)).map((rel) => ({ rel, mode: mode(rel), type: 'blob', oid: oid(rel) })),
    readMany: (oids: string[]) => new Map(oids.map((o) => {
      const rel = Object.keys(files).find((r) => oid(r) === o)!;
      fail(rel);
      return [o, Buffer.from(files[rel])];
    })),
  };
}

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const MANIFEST = 'src/data/stageBCertifiedSet.ts';

/** A certified set over `code`, bound to the code as given (the state after a reviewed --write). */
function bound(code: Files): Files {
  const certified = Object.keys(code).sort();
  const man = {
    roots: ['src/core/Gate.ts'],
    certified,
    excluded: [],
    fingerprint: fingerprintOf(memReader(code), certified),
    fileHashes: Object.fromEntries(certified.map((f) => [f, sha(code[f])])),
    artifactDigest: 'a'.repeat(64),
  };
  return { ...code, [MANIFEST]: `export const STAGE_B_CERTIFIED_SET = ${JSON.stringify(man, null, 2)} as const;\n` };
}

const CODE: Files = {
  'src/core/Gate.ts': "import { observe } from './Observer.js';\nexport const gate = () => observe();\n",
  'src/core/Observer.ts': "const KNOWN = new Set(['session_meta']);\nexport const observe = () => KNOWN.size;\n",
};
const CHANGED_OBSERVER = CODE['src/core/Observer.ts'].replace("'session_meta'", "'session_meta', 'token_usage_record'");

describe('Stage-B certified code on the merged tree', () => {
  it('unchanged certified code passes', () => {
    expect(stageBMergedTreeVerdict(memReader(bound(CODE))).verdict).toBe('ok');
  });

  it('a legitimate change rebound in the same head passes', () => {
    expect(stageBMergedTreeVerdict(memReader(bound({ ...CODE, 'src/core/Observer.ts': CHANGED_OBSERVER }))).verdict).toBe('ok');
  });

  it('a stale head that changes certified code without a rebind refuses, naming the file (the #3861 and #4310 shape)', () => {
    const tree = { ...bound(CODE), 'src/core/Observer.ts': CHANGED_OBSERVER };
    const v = stageBMergedTreeVerdict(memReader(tree));
    expect(v.verdict).toBe('refuse');
    expect(v.detail).toContain('certified source drifted: src/core/Observer.ts');
    expect(v.fix).toContain('fresh canary');
    expect(v.fix).toContain('never a digest-only update');
  });

  it('a new import in the certified closure that is not classified refuses', () => {
    const tree = bound(CODE);
    tree['src/core/Gate.ts'] = `import { x } from './Extra.js';\n${CODE['src/core/Gate.ts']}`;
    tree['src/core/Extra.ts'] = 'export const x = 1;\n';
    const v = stageBMergedTreeVerdict(memReader(tree));
    expect(v.verdict).toBe('refuse');
    expect(v.detail).toContain('unclassified closure member: src/core/Extra.ts');
  });

  it('a certified file that cannot be read is unknown, never a refusal', () => {
    const v = stageBMergedTreeVerdict(memReader(bound(CODE), ['src/core/Observer.ts']));
    expect(v.verdict).toBe('unknown');
    expect(v.detail).toContain('could not be read');
  });

  it('a certified file that is a link in the merged tree is unknown, never judged', () => {
    expect(stageBMergedTreeVerdict(memReader(bound(CODE), [], { 'src/core/Observer.ts': '120000' })).verdict).toBe('unknown');
  });

  it('an unparseable manifest is unknown, never a refusal', () => {
    expect(stageBMergedTreeVerdict(memReader({ ...CODE, [MANIFEST]: 'export const X = 1;\n' })).verdict).toBe('unknown');
  });

  it('ignores the fixed-wait inputs entirely (independent rule)', () => {
    const tree = { ...bound(CODE), 'tests/unit/x.test.ts': `${sleepLine(500)}\n`, 'tests/unit/test-fixed-wait-ratchet.baseline.json': '{not json' };
    expect(stageBMergedTreeVerdict(memReader(tree)).verdict).toBe('ok');
  });
});

const BASELINE = 'tests/unit/test-fixed-wait-ratchet.baseline.json';
const RATCHET = 'tests/unit/test-fixed-wait-ratchet.test.ts';
const baselineOf = (perFile: Record<string, number>) => JSON.stringify({ total: Object.values(perFile).reduce((a, b) => a + b, 0), perFile });
const ratchet = (perFile: Record<string, number>): Files => ({ [BASELINE]: baselineOf(perFile), [RATCHET]: '// the ratchet\n' });

describe('fixed-wait ratchet on the merged tree', () => {
  const E2E = 'tests/e2e/recommended-services-alive.test.ts';
  const twoWaits = `${timerLine(100)}\n${sleepLine(200)}\n`;

  it('a file at its baseline passes', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: twoWaits })).verdict).toBe('ok');
  });

  it('the #3536 head refuses: its 50 ms wait lifts the file above the baseline', () => {
    const v = fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: `${twoWaits}${PR3536_LINE}\n` }));
    expect(v.verdict).toBe('refuse');
    expect(v.detail).toContain(`${E2E}: 3 fixed waits, baseline 2`);
    expect(v.fix).toContain('waitFor()');
    expect(v.fix).toContain('never raise the baseline');
  });

  it('the same wait marked fixed-wait-ok passes', () => {
    const marked = `${twoWaits}${PR3536_LINE} // fixed-wait-ok: lets the timer fire once\n`;
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: marked })).verdict).toBe('ok');
  });

  it('a new test file absent from the baseline with any wait refuses, as the ratchet does', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({}), 'tests/unit/new.test.ts': `${sleepLine(300)}\n` })).verdict).toBe('refuse');
  });

  it('skips fixtures, node_modules, non-test files and the ratchet itself, as the ratchet does', () => {
    const v = fixedWaitMergedTreeVerdict(memReader({
      ...ratchet({}),
      [RATCHET]: `${sleepLine(300)}\n`,
      'tests/fixtures/a/slow.test.ts': `${sleepLine(300)}\n`,
      'tests/unit/node_modules/x/slow.test.ts': `${sleepLine(300)}\n`,
      'tests/unit/helper.ts': `${sleepLine(300)}\n`,
    }));
    expect(v.verdict).toBe('ok');
  });

  it('no ratchet at all (neither its test nor its baseline) applies none: a base older than the rule', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ [E2E]: `${PR3536_LINE}\n` })).verdict).toBe('ok');
  });

  it('the ratchet test without its baseline, or the baseline without its test, is unknown, never a pass', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ [RATCHET]: '//\n', [E2E]: `${PR3536_LINE}\n` })).verdict).toBe('unknown');
    expect(fixedWaitMergedTreeVerdict(memReader({ [BASELINE]: baselineOf({}), [E2E]: `${PR3536_LINE}\n` })).verdict).toBe('unknown');
  });

  it('a baseline that is not a regular file is unknown', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: twoWaits }, [], { [BASELINE]: '120000' })).verdict).toBe('unknown');
  });

  it('a ratcheted test that is a link is unknown, never counted as empty', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: twoWaits }, [], { [E2E]: '120000' })).verdict).toBe('unknown');
  });

  it('an unreadable baseline or test file is unknown, never a refusal', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({}), [BASELINE]: '{not json', [E2E]: twoWaits })).verdict).toBe('unknown');
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: twoWaits }, [E2E])).verdict).toBe('unknown');
  });

  it('ignores the Stage-B inputs entirely (independent rule)', () => {
    expect(fixedWaitMergedTreeVerdict(memReader({ ...ratchet({ [E2E]: 2 }), [E2E]: twoWaits, [MANIFEST]: 'not a manifest' })).verdict).toBe('ok');
  });
});

describe('preflight rows and records', () => {
  it('only a proven mismatch refuses; unknown could not run', () => {
    expect(mergedTreeRow({ verdict: 'ok', detail: 'd' }).status).toBe('OK');
    expect(mergedTreeRow({ verdict: 'refuse', detail: 'd', fix: 'f' })).toMatchObject({ status: 'REFUSAL', fix: 'f' });
    expect(mergedTreeRow({ verdict: 'unknown', detail: 'd' }).status).toBe('COULD NOT RUN');
  });

  it('an ls-tree record keeps everything after the first tab as the path', () => {
    expect(parseLsTreeLine(`100644 blob ${'a'.repeat(40)}\ttests/odd\tname.test.ts`)).toMatchObject({ rel: 'tests/odd\tname.test.ts', mode: '100644' });
    expect(() => parseLsTreeLine('no tab here')).toThrow(TreeReadError);
  });

  it('this test file holds no fixed wait of its own', () => {
    expect(countFixedWaits(fs.readFileSync(__filename, 'utf8'))).toBe(0);
  });
});

describe('gitTreeReader on a real trial merge (stale head onto a newer base)', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/landing-preflight-merged-tree.test.ts:afterEach' });
  });

  function repo() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'merged-tree-'));
    dirs.push(dir);
    // Reads (rev-parse) go bare: SafeGitExecutor's read surface refuses -c identity overrides; writes admit them.
    const ID = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];
    const g = (args: string[]) => SafeGitExecutor.run(args[0] === 'rev-parse' ? args : [...ID, ...args], { cwd: dir, operation: 'tests/unit/landing-preflight-merged-tree.test.ts:repo' }).trim();
    g(['init', '-q', '-b', 'main']);
    return { g, dir };
  }
  const write = (dir: string, files: Files) => {
    for (const [rel, text] of Object.entries(files)) { fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); }
  };

  it('judges the merge of an old head with a newer base rule; links and unknown trees are unknown', () => {
    const { g, dir } = repo();
    write(dir, { 'tests/e2e/a.test.ts': 'it("a", () => {});\n', 'README.md': 'x\n' });
    g(['add', '-A']); g(['commit', '-q', '-m', 'fork']);
    const fork = g(['rev-parse', 'HEAD']);
    // The head, cut before the rule: adds one 50 ms wait.
    g(['checkout', '-q', '-b', 'head']);
    write(dir, { 'tests/e2e/a.test.ts': `it("a", async () => {\n${PR3536_LINE}\n});\n` });
    g(['commit', '-q', '-am', 'head']);
    const head = g(['rev-parse', 'HEAD']);
    // Main, later: introduces the ratchet (its test and its baseline) with this file at 0.
    g(['checkout', '-q', 'main']);
    write(dir, ratchet({}));
    g(['add', '-A']); g(['commit', '-q', '-m', 'ratchet']);
    const tree = g(['merge-tree', '--write-tree', '--name-only', 'main', head]).split('\n')[0];

    // The head alone passes (no rule in its tree); the merged tree refuses; the fork passes.
    expect(fixedWaitMergedTreeVerdict(gitTreeReader(g(['rev-parse', `${head}^{tree}`]), dir)).verdict).toBe('ok');
    const v = fixedWaitMergedTreeVerdict(gitTreeReader(tree, dir));
    expect(v.verdict).toBe('refuse');
    expect(v.detail).toContain('tests/e2e/a.test.ts: 1 fixed waits, baseline 0');
    expect(fixedWaitMergedTreeVerdict(gitTreeReader(g(['rev-parse', `${fork}^{tree}`]), dir)).verdict).toBe('ok');

    // A ratcheted test committed as a link is unknown.
    SafeFsExecutor.safeRmSync(path.join(dir, 'tests/e2e/a.test.ts'), { operation: 'tests/unit/landing-preflight-merged-tree.test.ts:link-case' });
    fs.symlinkSync('../../README.md', path.join(dir, 'tests/e2e/a.test.ts'));
    g(['add', '-A']); g(['commit', '-q', '-m', 'link']);
    expect(fixedWaitMergedTreeVerdict(gitTreeReader(g(['rev-parse', 'HEAD^{tree}']), dir)).verdict).toBe('unknown');

    expect(fixedWaitMergedTreeVerdict(gitTreeReader('0'.repeat(40), dir)).verdict).toBe('unknown');
    expect(stageBMergedTreeVerdict(gitTreeReader('0'.repeat(40), dir)).verdict).toBe('unknown');
    expect(() => gitTreeReader('not-a-tree', dir)).toThrow(TreeReadError);
  });
});
