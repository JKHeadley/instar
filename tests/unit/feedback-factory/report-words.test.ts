/**
 * Does a fix made from somebody's report say anything the report says? (docs/specs/feedback-triage-and-execution.md §4)
 * The comparison itself, and the search for a word in our code. The report here is invented.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../../src/core/SafeGitExecutor.js';
import { SafeAttemptGit } from '../../../src/feedback-factory/execute/executorPorts.js';
import { repeatsReport } from '../../../src/feedback-factory/execute/reportWords.js';

const TITLE = 'The blue lamp zorbifies';
const TEXT = 'Whenever my neighbour Quillfeather waters the plants the blue lamp goes dark for nine minutes.';

describe('the last look at a change before it becomes public', () => {
  const look = (path_: string, text: string, base: string | null = null, absent: string[] = ['quillfeather', 'zorbifies'], report = TEXT) =>
    repeatsReport({ title: TITLE, text: report }, [{ path: path_, kind: base === null ? 'added' : 'modified', bytes: Buffer.from(text) }], () => (base === null ? null : Buffer.from(base)),
      async (words) => words.some((w) => absent.includes(w)));

  it.each([
    ['six words in a row, over a line break and other marks', 'src/a.ts', '// WATERS the plants,\n// the Blue lamp!', 'six-words-in-a-row'],
    ['one word that is not in our code', 'src/a.ts', "const name = 'Quillfeather';", 'a-word-not-in-our-code'],
    ['such a word joined with a capital', 'src/a.ts', 'const quillfeatherLamp = 1;', 'a-word-not-in-our-code'],
    ['such a word joined with an underscore', 'src/a.ts', 'const lamp_quillfeather = 1;', 'a-word-not-in-our-code'],
    ['a part of a joined name in the report', 'src/a.ts', 'const acorn = 1;', 'a-word-not-in-our-code', 'It says acornTower_nine.', ['acorn']],
    ['such a word in the name of a new file', 'tests/zorbifies.test.ts', 'x', 'a-word-not-in-our-code'],
    ['nothing of it', 'src/a.ts', "const lamp = 'blue'; // the plants", null],
  ])('finds %s', async (_what, file, text, sign, report = TEXT, absent = undefined as string[] | undefined) => { expect(await look(file, text, null, absent, report)).toBe(sign); });

  it('leaves out what stood in the file before', async () => {
    expect(await look('src/a.ts', `// ${TEXT}\nconst a = 2;`, `// ${TEXT}\nconst a = 1;`)).toBeNull();
  });

  it('stops at a file it cannot read as text', async () => { expect(await look('a.bin', 'a\0b')).toBe('unreadable-file'); });
});

describe('the search for a word in our code', () => {
  it('finds it in any case, and says when it is nowhere', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'word-search-'));
    try {
      const opts = { cwd: dir, operation: 'report-words.test.ts', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } };
      const git = (...args: string[]) => SafeGitExecutor.execSync(['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], opts);
      git('init', '-q'); fs.writeFileSync(path.join(dir, 'a.txt'), 'A Lamp here\n'); git('add', 'a.txt'); git('commit', '-q', '-m', 'one');
      const sha = SafeGitExecutor.readSync(['rev-parse', 'HEAD'], { cwd: dir, operation: 'report-words.test.ts' }).trim();
      const port = new SafeAttemptGit();
      expect(await port.anyWordAbsent(dir, sha, ['lamp', 'here'], dir)).toBe(false);
      expect(await port.anyWordAbsent(dir, sha, ['lamp', 'her'], dir)).toBe(true);
      await expect(port.anyWordAbsent(dir, 'f'.repeat(40), ['lamp'], dir)).rejects.toThrow('could not say');
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'report-words.test.ts' }); }
  });
});
