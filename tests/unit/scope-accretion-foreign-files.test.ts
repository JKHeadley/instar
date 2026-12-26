/**
 * The scope hold does not charge a run for what is PROVEN to be another conversation's work, and
 * goes on charging whenever it cannot tell. Real git checkouts with made-up files.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileWriterRecord } from '../../src/core/FileWriterRecord.js';
import { computeUnbuiltSet, runAccretionSweep } from '../../src/core/ScopeAccretionSweep.js';
import type { AutonomousRunRecord } from '../../src/core/AutonomousRunStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';

const T0 = Date.parse('2026-12-25T10:00:00.000Z');
const MIN = 60_000;
const RUN = '100';
const OTHER = '200';
const THIRD = '300';

let dir: string, state: string, home: string, mine: string, theirs: string, base: string;
let clock: number;
let writers: FileWriterRecord;

const OP = 'tests/unit/scope-accretion-foreign-files.test.ts';
const git = (cwd: string, ...args: string[]) => SafeGitExecutor.run(args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], operation: OP });
const put = (root: string, rel: string, text = 'made up\n') => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
};
/** A file made with the Write tool by a session of `who` (null: a session nobody can place). */
const write = (who: string | null, root: string, rel: string, at = T0 + MIN) => {
  put(root, rel);
  clock = at;
  writers.record(path.join(root, rel), undefined, who);
};
const commit = (root: string) => { git(root, 'add', '-A'); git(root, 'commit', '-qm', 'made up'); };
const stateFile = () => path.join(state, 'state', 'file-writers.json');

async function charged(opts: { startedAt?: string; maxPaths?: number } = {}): Promise<string[]> {
  const startedAt = opts.startedAt ?? new Date(T0).toISOString();
  const rec = { runId: 'r', topicId: RUN, startedAt, worktreeFirstSeen: {},
    baseRoots: [{ root: mine, startSha: base, shared: false }, { root: home, startSha: base, shared: true }] } as unknown as AutonomousRunRecord;
  const sweep = await runAccretionSweep(rec, { readGit: (args, cwd) => git(cwd, ...args), maxPaths: opts.maxPaths,
    worktreesDir: path.join(home, '.worktrees'), foreign: writers.forRun(RUN, startedAt) });
  return computeUnbuiltSet(sweep, [], [], {}).map((a) => `${path.basename(a.root)}: ${a.path}${a.deleted ? ' (deleted)' : ''}`).sort();
}

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foreign-files-')));
  state = path.join(dir, 'state-dir');
  home = path.join(dir, 'home'); mine = path.join(home, '.worktrees', 'mine'); theirs = path.join(home, '.worktrees', 'theirs');
  put(home, 'README.txt'); put(home, '.gitignore', '.worktrees/\n');
  git(home, 'init', '-q', '-b', 'main'); git(home, 'config', 'user.name', 't'); git(home, 'config', 'user.email', 't@t'); commit(home);
  base = git(home, 'rev-parse', 'HEAD').trim();
  git(home, 'worktree', 'add', '-q', '-b', 'mine', mine); git(home, 'worktree', 'add', '-q', '-b', 'theirs', theirs);
  clock = T0 - 60 * MIN;
  writers = new FileWriterRecord(state, () => clock);
  writers.record('/made-up/docs/specs/first.md', undefined, OTHER); // the record begins an hour before the run
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
});

describe('what another conversation made is not charged', () => {
  it('its open file in the shared folder and in its own checkout', async () => {
    write(OTHER, home, 'scripts/theirs.sh'); write(OTHER, theirs, 'docs/specs/theirs.md');
    expect(await charged()).toEqual([]);
  });

  it('its commit is charged in no checkout, and is not called deleted where the file never was', async () => {
    write(OTHER, theirs, 'docs/specs/theirs.md'); commit(theirs);
    expect(await charged()).toEqual([]);
  });

  it('its commits followed by an open change of the same file', async () => {
    write(OTHER, theirs, 'docs/specs/theirs.md'); commit(theirs);
    write(OTHER, theirs, 'docs/specs/theirs.md', T0 + 5 * MIN); put(theirs, 'docs/specs/theirs.md', 'more\n');
    expect(await charged()).toEqual([]);
  });

  it('two other conversations wrote it', async () => {
    write(OTHER, home, 'docs/audits/shared.md'); write(THIRD, home, 'docs/audits/shared.md', T0 + 2 * MIN);
    expect(await charged()).toEqual([]);
  });

  it('many foreign files do not push an own one off the list', async () => {
    for (let i = 0; i < 12; i++) write(OTHER, home, `docs/specs/a${i}.md`);
    write(RUN, mine, 'scripts/own.sh');
    expect(await charged({ maxPaths: 5 })).toEqual(['mine: scripts/own.sh']);
  });

  it('a path through a link and a relative path mean the same file', async () => {
    const link = path.join(dir, 'link'); fs.symlinkSync(home, link);
    put(home, 'docs/specs/linked.md'); put(home, 'docs/specs/relative.md'); clock = T0 + MIN;
    writers.record(path.join(link, 'docs/specs/linked.md'), undefined, OTHER);
    writers.record('specs/relative.md', path.join(link, 'docs'), OTHER);
    expect(await charged()).toEqual([]);
  });

  it('the proof survives a restart of the server', async () => {
    write(OTHER, home, 'docs/specs/theirs.md');
    writers = new FileWriterRecord(state, () => clock);
    expect(await charged()).toEqual([]);
  });
});

describe('whenever it cannot tell, the file is charged', () => {
  const HELD = ['home: docs/specs/x.md'];

  it('a file of the run itself, open or committed', async () => {
    write(RUN, mine, 'docs/specs/own.md'); commit(mine); write(RUN, mine, 'scripts/own.sh');
    expect(await charged()).toEqual(expect.arrayContaining(['mine: docs/specs/own.md', 'mine: scripts/own.sh']));
  });

  it.each([['the run', RUN], ['a session nobody can place', null]])('%s wrote it too, before or after the other one', async (_name, who) => {
    write(OTHER, home, 'docs/specs/x.md'); write(who, home, 'docs/specs/x.md', T0 + 2 * MIN);
    write(who, home, 'docs/specs/y.md', T0 - MIN); write(OTHER, home, 'docs/specs/y.md');
    expect(await charged()).toEqual([...HELD, 'home: docs/specs/y.md']);
  });

  it('only a session nobody can place wrote it, or a shell command that leaves no record', async () => {
    write(null, home, 'docs/specs/x.md'); put(home, 'docs/specs/shell.md');
    expect(await charged()).toEqual(['home: docs/specs/shell.md', ...HELD]);
  });

  it('the other conversation wrote it before the run began', async () => {
    write(OTHER, home, 'docs/specs/x.md', T0 - MIN);
    expect(await charged()).toEqual(HELD);
  });

  it('the start of the run cannot be read', async () => {
    write(OTHER, home, 'docs/specs/x.md');
    expect(await charged({ startedAt: 'yesterday' })).toEqual(HELD);
  });

  it('the record began only after the run did', async () => {
    write(OTHER, home, 'docs/specs/x.md');
    expect(await charged({ startedAt: new Date(T0 - 120 * MIN).toISOString() })).toEqual(HELD);
  });

  it.each(['{ not json', '{}', '{"since":0,"files":{"relative.md":{"200":1}}}', '{"since":0,"files":{"/a/docs/specs/b.md":{"200":"soon"}}}'])('the record is damaged: %s', async text => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    write(OTHER, home, 'docs/specs/x.md');
    fs.writeFileSync(stateFile(), text);
    writers = new FileWriterRecord(state, () => clock);
    expect(await charged()).toEqual(HELD);
    write(OTHER, home, 'docs/specs/x.md', T0 + 9 * MIN); // written again after the damage: what came before is still not known
    expect(await charged()).toEqual(HELD);
    expect(warn).toHaveBeenCalled();
  });

  it('a write could not be saved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    write(OTHER, home, 'docs/specs/x.md');
    fs.mkdirSync(`${stateFile()}.${process.pid}.tmp`); // the next save cannot write its temporary file
    write(RUN, mine, 'docs/specs/own.md', T0 + 2 * MIN);
    expect(await charged()).toEqual([...HELD, 'mine: docs/specs/own.md']);
    expect(warn).toHaveBeenCalled();
  });

  it('the run wrote the file too, that could not be saved, and the server restarted', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    write(OTHER, home, 'docs/specs/x.md');
    const blocked = `${stateFile()}.${process.pid}.tmp`;
    fs.mkdirSync(blocked);
    write(RUN, home, 'docs/specs/x.md', T0 + 2 * MIN);
    SafeFsExecutor.safeRmSync(blocked, { recursive: true, operation: OP });
    writers = new FileWriterRecord(state, () => clock);
    expect(await charged()).toEqual(HELD);
  });

  it('a relative path without a folder: nobody knows which file that was', async () => {
    write(OTHER, home, 'docs/specs/x.md'); clock = T0 + 2 * MIN; writers.record('docs/specs/x.md', undefined, RUN);
    expect(await charged()).toEqual(HELD);
  });

  it('the run committed a file, removed it by switching back, and another conversation has one of the same name', async () => {
    git(mine, 'switch', '-q', '-c', 'side'); put(mine, 'docs/specs/x.md', 'mine\n'); commit(mine); git(mine, 'switch', '-q', 'mine');
    write(OTHER, theirs, 'docs/specs/x.md'); commit(theirs);
    expect(await charged()).toEqual(expect.arrayContaining(['mine: docs/specs/x.md (deleted)']));
  });

  it('the run wrote a file of the same name in its own checkout', async () => {
    write(RUN, mine, 'docs/specs/x.md'); SafeFsExecutor.safeRmSync(path.join(mine, 'docs'), { recursive: true, operation: OP });
    write(OTHER, theirs, 'docs/specs/x.md'); commit(theirs);
    expect(await charged()).toEqual(expect.arrayContaining(['mine: docs/specs/x.md (deleted)']));
  });
});

describe('the record stays small and holds no contents', () => {
  it('only paths the hold can charge, with conversation and time, readable by the owner only', () => {
    put(home, 'src/index.ts'); clock = T0 + MIN; writers.record(path.join(home, 'src/index.ts'), undefined, OTHER);
    write(OTHER, home, 'docs/specs/x.md');
    expect(JSON.parse(fs.readFileSync(stateFile(), 'utf8'))).toEqual({ since: T0 - 60 * MIN + 1,
      files: { '/made-up/docs/specs/first.md': { [OTHER]: T0 - 60 * MIN }, [path.join(home, 'docs/specs/x.md')]: { [OTHER]: T0 + MIN } } });
    expect(fs.statSync(stateFile()).mode & 0o777).toBe(0o600);
  });

  it('forgets the oldest after a thousand paths and after seven days, and then proves nothing for a run from before that', () => {
    const at = (n: number) => `/made-up/docs/specs/n${n}.md`;
    for (let n = 0; n < 1000; n++) { clock = T0 + n; writers.record(at(n), undefined, OTHER); }
    const early = new Date(T0 - MIN).toISOString();
    expect(writers.forRun(RUN, early).isForeign(at(999))).toBe(true); // only the hour-old first path went
    clock = T0 + 1000; writers.record(at(1000), undefined, OTHER);
    expect(writers.forRun(RUN, early).isForeign(at(999))).toBe(false);
    expect(writers.forRun(RUN, new Date(T0 + 1).toISOString()).isForeign(at(999))).toBe(true);
    clock = T0 + 8 * 24 * 60 * MIN; writers.record(at(1001), undefined, OTHER);
    const now = writers.forRun(RUN, new Date(clock).toISOString());
    expect(now.isForeign(at(1001))).toBe(true); expect(now.isForeign(at(1000))).toBe(false);
  });
});
