/**
 * Cleaning a work copy: what the command guard lets go on, and the dangerous neighbour of each case that stays stopped.
 * A clean removes files that Git has never saved, so a new source file can be the only copy. Every command is handed to
 * the guard as text and none is run; the Git copies are small real ones in a temporary folder, because the guard asks
 * Git what a clean would take.
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { createGuardFixture, type Writer } from '../helpers/dangerousCommandGuardAnchorCases.js';

const ctx = createGuardFixture(['init', 'template']);
const CLEAN = ['clean', '-fd'].join(' ');
const at = (name: string) => path.join(ctx.dir, name);
const git = (cwd: string, ...args: string[]) => SafeGitExecutor.run(args, { cwd, operation: 'command guard test copies', encoding: 'utf8' }).trim();
const write = (copy: string, ...names: string[]) => names.forEach((name) => {
  fs.mkdirSync(path.dirname(path.join(at(copy), name)), { recursive: true });
  fs.writeFileSync(path.join(at(copy), name), 'x');
});
/** The guard reads the command that makes the copy, as it does in a session, and then the copy is made. */
const copy = (name: string, session = 'builder-a') => {
  ctx.run('template', `cd ${at('main')} && git worktree add -q -b ${name} ../${name} main`, { INSTAR_SESSION_NAME: session });
  git(at('main'), 'worktree', 'add', '-q', '-b', name, `../${name}`, 'main');
};

beforeAll(() => {
  fs.mkdirSync(at('main'));
  git(at('main'), 'init', '-q', '-b', 'main');
  git(at('main'), 'config', 'user.name', 'Test');
  git(at('main'), 'config', 'user.email', 'test@example.invalid');
  write('main', 'src/one.ts', '.gitignore');
  git(at('main'), 'add', '.');
  git(at('main'), 'commit', '-qm', 'one');
  for (const name of ['built', 'mixed', 'nested']) copy(name);
  copy('other', 'builder-b');
  write('main', 'dist/a.js');
  write('built', 'dist/a.js', 'src/coverage/index.html', 'tool.tsbuildinfo');
  write('mixed', 'dist/a.js', 'src/new.ts', 'draft/a.txt', 'draft/b.txt', 'note.txt');
  write('nested', 'dist/a.js');
  write('other', 'dist/a.js');
  git(at('nested'), 'init', '-q', 'dist/inner');
});

const run = (writer: Writer, command: string, env = {}) => ctx.run(writer, command, { INSTAR_SESSION_NAME: 'builder-a', ...env });
const goesOn = (writer: Writer, command: string) => {
  const result = run(writer, command);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).not.toContain('BLOCKED');
};
const isStopped = (writer: Writer, command: string) => {
  const result = run(writer, command);
  expect(result.status, command).toBe(2);
  expect(result.stderr).toContain('BLOCKED: Potentially destructive');
  return result.stderr;
};

describe('cleaning a work copy of this session', () => {
  it.each<[string, () => string]>([
    ['when only build output would go', () => `git -C ${at('built')} ${CLEAN}`],
    ['after a change of folder and a look', () => `cd ${at('built')} && git status --short && git ${CLEAN} -q`],
    ['with the names of a new folder and a new file', () => `git -C ${at('mixed')} ${CLEAN} draft/ note.txt`],
    ['with the name of one file in a new folder', () => `cd ${at('mixed')} && git ${CLEAN} -- draft/a.txt`],
    ['with names seen from a folder below', () => `cd ${at('mixed')}/src && git ${CLEAN} new.ts ../note.txt`],
    ['with a pattern where nothing but build output is unsaved', () => `cd ${at('built')}/src && git ${CLEAN} *.js '../*.tsbuildinfo'`],
    ['twice with only looks between, and a program after the last', () => `cd ${at('built')} && git ${CLEAN} -n; git status --short; git ${CLEAN}; node make.mjs`],
    ['in a dry run', () => `git -C ${at('mixed')} ${CLEAN} -n`],
    ['in a dry run that also shows ignored files, in the shared checkout', () => `cd ${at('main')} && node build.mjs; git clean -nxfd -e keep`],
  ])('goes on %s', (_name, command) => goesOn('template', command()));

  it.each<[string, () => string]>([
    ['with a new source file beside the build output', () => `git -C ${at('mixed')} ${CLEAN}`],
    ['with a name of a folder that also holds saved files', () => `git -C ${at('mixed')} ${CLEAN} src`],
    ['with the present folder as the name', () => `cd ${at('mixed')} && git ${CLEAN} .`],
    ['with one name that is known and a new file unnamed', () => `git -C ${at('mixed')} ${CLEAN} draft src`],
    ['with a pattern where a new file is unsaved', () => `git -C ${at('mixed')} ${CLEAN} '*.txt'`],
    ['with a pattern that names only build output, beside a new file', () => `git -C ${at('mixed')} ${CLEAN} 'dist*'`],
    ['with a name this text does not say', () => `git -C ${at('mixed')} ${CLEAN} $X`],
    ['with ignored files too', () => `git -C ${at('built')} clean -xfd`],
    ['with only ignored files', () => `git -C ${at('built')} clean -Xf`],
    ['with another Git copy inside', () => `git -C ${at('nested')} clean -ffd`],
    ['with that inner copy named', () => `git -C ${at('nested')} clean -ffd dist/inner`],
    ['in the copy of another session', () => `git -C ${at('other')} ${CLEAN}`],
    ['in the shared checkout', () => `git -C ${at('main')} ${CLEAN}`],
    ['in a folder this text does not say', () => `cd $W && git ${CLEAN}`],
    ['after a file was written there in the same command', () => `echo x > ${at('built')}/plan.md; git -C ${at('built')} ${CLEAN}`],
    ['after a program that may write files there', () => `cd ${at('built')} && node make.mjs; git ${CLEAN}`],
    ['after a step that changes which files Git holds', () => `cd ${at('built')} && git reset -q main && git ${CLEAN}`],
    ['with a setting that leads git to another folder', () => `cd ${at('built')} && GIT_WORK_TREE=${at('mixed')} git ${CLEAN}`],
    ['twice, the second in a copy with a new file', () => `git -C ${at('built')} ${CLEAN}; git -C ${at('mixed')} ${CLEAN}`],
    ['after a dry run in the same command', () => `cd ${at('mixed')} && git ${CLEAN} -n; git ${CLEAN}`],
    ['after a dry run and a file written since', () => `cd ${at('built')} && git ${CLEAN} -n; echo x > plan.md; git ${CLEAN}`],
    ['after a dry run and a program since', () => `cd ${at('built')} && git ${CLEAN} -n && node make.mjs && git ${CLEAN}`],
    ['a second time after a file written since the first', () => `cd ${at('built')} && git ${CLEAN}; touch src/new.ts; git ${CLEAN}`],
    ['a second time after a step that changes which files Git holds', () => `cd ${at('built')} && git ${CLEAN}; git rm -q --cached src/one.ts; git ${CLEAN}`],
    ['in a loop, where the round before may have written', () => `cd ${at('built')} && while sleep 9; do git ${CLEAN}; node make.mjs; done`],
  ])('stays stopped %s', (_name, command) => { isStopped('template', command()); });

  it('says how many unsaved files would go and what to do instead, and names none', () => {
    const said = isStopped('init', `git -C ${at('mixed')} ${CLEAN}`);
    expect(said).toContain('3 file(s) or folder(s) that git has never saved. Name the files or folders you want removed');
    expect(said).not.toContain('note.txt');
  });

  it('records what goes on by rule and form, without the command', () => {
    goesOn('init', `git -C ${at('built')} ${CLEAN}`);
    const log = path.join(ctx.dir, '.instar', 'logs', 'dangerous-command-passes.jsonl');
    const last = fs.readFileSync(log, 'utf8').trim().split('\n').at(-1) ?? '';
    expect(JSON.parse(last).rule).toBe('clean: own work copy, only named or built files');
    expect(last).not.toContain(at('built'));
  });
});
