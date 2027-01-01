/**
 * What the command guard lets go on because the text itself shows that nothing is lost, and the dangerous neighbour of
 * each case that stays stopped: a hard reset of a work copy this session made, and words of a database that no
 * database gets. Every command is handed to the guard as text and none is run; the Git copies are small real ones in
 * a temporary folder, because the guard asks Git whether anything is unsaved.
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { createGuardFixture, DELETE_FROM, DROP_TABLE, HARD_RESET, type Writer } from '../helpers/dangerousCommandGuardAnchorCases.js';

const ctx = createGuardFixture(['init', 'template']);
const RESET = HARD_RESET.replace('git ', '');
const DROP = `${DROP_TABLE} users`;
const DELETE = `${DELETE_FROM} users`;
const at = (name: string) => path.join(ctx.dir, name);
const git = (cwd: string, ...args: string[]) => SafeGitExecutor.run(args, { cwd, operation: 'command guard test copies', encoding: 'utf8' }).trim();
const save = (cwd: string, name: string) => {
  fs.writeFileSync(path.join(cwd, name), 'x');
  git(cwd, 'add', name);
  git(cwd, 'commit', '-qm', name);
  return git(cwd, 'rev-parse', 'HEAD');
};
/** The guard reads the command that makes the copy, as it does in a session, and then the copy is made. */
const copy = (name: string, session = 'builder-a', noted = true) => {
  if (noted) ctx.run('template', `cd ${at('main')} && git worktree add -q -b ${name} ../${name} main`, { INSTAR_SESSION_NAME: session });
  git(at('main'), 'worktree', 'add', '-q', '-b', name, `../${name}`, 'main');
};
let first = '';
let second = '';

beforeAll(() => {
  fs.mkdirSync(at('main'));
  git(at('main'), 'init', '-q', '-b', 'main');
  git(at('main'), 'config', 'user.name', 'Test');
  git(at('main'), 'config', 'user.email', 'test@example.invalid');
  first = save(at('main'), 'one');
  second = save(at('main'), 'two');
  for (const name of ['clean', 'dirty', 'ahead', 'kept', 'extra']) copy(name);
  copy('other', 'builder-b');
  copy('unknown', 'builder-a', false);
  fs.writeFileSync(path.join(at('dirty'), 'one'), 'changed');
  save(at('ahead'), 'mine');
  save(at('kept'), 'mine2');
  git(at('kept'), 'branch', 'saved');
  git(at('extra'), 'checkout', '-q', '-B', 'extra', first);
  fs.writeFileSync(path.join(at('extra'), 'two'), 'not saved');
  // With this setting Git marks each file it writes as unchanged, and no longer looks at it.
  git(at('main'), 'config', 'core.ignoreStat', 'true');
  copy('hidden');
  git(at('main'), 'config', 'core.ignoreStat', 'false');
  fs.writeFileSync(path.join(at('hidden'), 'one'), 'changed');
  // Two branches to go to: "wide" holds outside.txt and src/new.txt, in "flat" src is a file.
  for (const name of ['wide', 'flat', 'above', 'below', 'letters', 'beside', 'turned']) {
    copy(name);
    if (!['flat', 'letters'].includes(name)) fs.mkdirSync(path.join(at(name), 'src'));
  }
  save(at('wide'), 'outside.txt');
  save(at('wide'), 'src/new.txt');
  save(at('flat'), 'src');
  git(at('turned'), 'checkout', '-q', '-B', 'turned', 'wide');
  for (const file of ['above/outside.txt', 'below/src/new.txt', 'letters/Outside.TXT', 'beside/note.txt', 'turned/src/mine.txt']) fs.writeFileSync(at(file), 'not saved');
  fs.writeFileSync(at('there.db'), '');
});

const run = (writer: Writer, command: string) => ctx.run(writer, command, { INSTAR_SESSION_NAME: 'builder-a' });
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

describe('a hard reset in a work copy of this session', () => {
  it.each<[string, () => string]>([
    ['to the main line', () => `git -C ${at('clean')} ${RESET} main`],
    ['to a commit', () => `git -C ${at('clean')} reset -q --hard ${first}`],
    ['after a change of folder, a fetch and a look', () => `cd ${at('clean')} && git status --short && git fetch -q origin; git ${RESET} main && node build.mjs`],
    ['in a folder held under a name', () => `B=${at('clean')}\ngit -C $B ${RESET} ${second}`],
    ['when its own commit is saved on another branch', () => `git -C ${at('kept')} ${RESET} main`],
    ['twice with only a look between, and a program after the last', () => `cd ${at('clean')} && git ${RESET} main; git status --short; git ${RESET} main && node build.mjs`],
    ['to its own last commit, which nobody else holds', () => `cd ${at('ahead')} && git reset -q && git ${RESET}`],
    ['from a folder below, with a new file that the target does not have', () => `cd ${at('beside')}/src && git ${RESET} wide`],
    ['after a file was written outside it', () => `git -C ${at('clean')} log -1 > ${at('log.txt')}; git -C ${at('clean')} ${RESET} main`],
  ])('goes on %s', (_name, command) => goesOn('template', command()));

  it.each<[string, () => string]>([
    ['with an unsaved change', () => `git -C ${at('dirty')} ${RESET} main`],
    ['with an edit in a file that Git was told to take as unchanged', () => `git -C ${at('hidden')} ${RESET} ${first}`],
    ['with a commit nobody else holds', () => `git -C ${at('ahead')} ${RESET} main`],
    ['with a new file that the target would overwrite', () => `git -C ${at('extra')} ${RESET} ${second}`],
    ['from a folder below, with such a new file above it', () => `cd ${at('above')}/src && git ${RESET} wide`],
    ['from a folder below, with such a new file in it', () => `cd ${at('below')}/src && git ${RESET} wide`],
    ['with such a new file whose name differs in capital letters only', () => `git -C ${at('letters')} ${RESET} wide`],
    ['with a new file in a folder that is a file in the target', () => `git -C ${at('turned')} ${RESET} flat`],
    ['in the copy of another session', () => `git -C ${at('other')} ${RESET} main`],
    ['in a copy nobody noted', () => `git -C ${at('unknown')} ${RESET} main`],
    ['in the shared checkout', () => `git -C ${at('main')} ${RESET} ${first}`],
    ['after a file of the copy was written in the same command', () => `echo x > ${at('clean')}/one; git -C ${at('clean')} ${RESET} main`],
    ['after a program that may change the copy', () => `cd ${at('clean')} && python3 fix.py; git ${RESET} main`],
    ['in a folder this text does not say', () => `cd $W && git ${RESET} main`],
    ['with a setting that leads git to another folder', () => `cd ${at('clean')} && GIT_DIR=${at('dirty')}/.git GIT_WORK_TREE=${at('dirty')} git ${RESET} main`],
    ['after such a setting was exported', () => `export GIT_WORK_TREE=${at('dirty')}; cd ${at('clean')} && git ${RESET} main`],
    ['to a target this text does not say', () => `git -C ${at('clean')} ${RESET} $X`],
    ['twice, the second in a copy with a change', () => `git -C ${at('clean')} ${RESET} main; git -C ${at('dirty')} ${RESET} main`],
    ['a second time after a saved file was changed since the first', () => `cd ${at('clean')} && git ${RESET} main; echo x > one; git ${RESET} main`],
    ['a second time after a new file since the first', () => `cd ${at('clean')} && git ${RESET} main; touch three; git ${RESET} main`],
    ['a second time after a commit made since the first', () => `cd ${at('clean')} && git ${RESET} main && git commit -qam work && git ${RESET} main`],
    ['a second time after a program since the first', () => `cd ${at('clean')} && git ${RESET} main && node make.mjs; git ${RESET} main`],
    ['after a reset that moves the branch away from a commit nobody else holds', () => `cd ${at('ahead')} && git reset -q main && git ${RESET}`],
    ['in a loop, where the round before may have changed the copy', () => `cd ${at('clean')} && while sleep 9; do git ${RESET} main; node make.mjs; done`],
    ['inside a loop over names', () => `for d in a b; do git -C $d ${RESET} main; done`],
  ])('stays stopped %s', (_name, command) => { isStopped('template', command()); });

  it('asks again for a second command, and stops it when a saved file was changed since the first', () => {
    const command = `git -C ${at('clean')} ${RESET} main`;
    goesOn('template', command);
    goesOn('template', command);
    const before = fs.readFileSync(path.join(at('clean'), 'one'));
    fs.writeFileSync(path.join(at('clean'), 'one'), 'changed since');
    try { isStopped('template', command); } finally { fs.writeFileSync(path.join(at('clean'), 'one'), before); }
  });

  it('the installed guard gives the same two answers, says what it found and records the pass by its form only', () => {
    const passes = at('.instar/logs/dangerous-command-passes.jsonl');
    const before = fs.existsSync(passes) ? fs.readFileSync(passes, 'utf8').trim().split('\n').length : 0;
    goesOn('init', `git -C ${at('clean')} ${RESET} main`);
    const last = fs.readFileSync(passes, 'utf8').trim().split('\n').slice(before);
    expect(last).toHaveLength(1);
    expect(last[0]).toContain('reset: own work copy, nothing unsaved');
    expect(last[0]).not.toContain(at('clean'));
    expect(isStopped('init', `git -C ${at('dirty')} ${RESET} main`)).toMatch(/Found: .+/);
  });
});

describe('words that change a database', () => {
  const python = (address: string, words: string) => `python3 - <<'PY'\nimport sqlite3\nc = sqlite3.connect(${address})\nc.execute('${words}')\nPY`;

  it.each<[string, () => string]>([
    ['in a search, beside another program', () => `grep -rnE "${DELETE}|x" src | head; node build.mjs`],
    ['in a commit message', () => `git commit -m "remove ${DELETE}" && python3 x.py`],
    ['in a test file that is written', () => `cat > a.test.ts <<'TS'\ndb.exec('${DROP}');\nTS\nnpx tsc --noEmit`],
    ['beside a database that gets a harmless question', () => `sqlite3 app.db "select count(*) from users"; grep "${DROP}" schema.sql`],
    ['in a database in memory', () => python(`':memory:'`, DELETE)],
    ['in a database in memory, by a second name for the call', () => `python3 - <<'PY'\nimport sqlite3\nc = sqlite3.connect(':memory:')\nf = c.execute\nf('${DROP}')\nPY`],
    ['in a new temporary file', () => `python3 - <<'PY'\nimport sqlite3, tempfile, os\nd = tempfile.mkdtemp()\np = os.path.join(d, 'a.db')\nc = sqlite3.connect(p)\nc.execute('${DROP}')\nPY`],
  ])('goes on %s', (_name, command) => goesOn('template', command()));

  it.each<[string, () => string]>([
    ['as an argument', () => `psql -c "${DROP}"`],
    ['through a pipe', () => `echo "${DELETE}" | psql app`],
    ['from attached text', () => `sqlite3 app.db <<'SQL'\n${DELETE};\nSQL`],
    ['on another machine', () => `ssh box 'psql -c "${DROP}"'`],
    ['from a file written in the same command', () => `cat > x.sql <<'SQL'\n${DROP};\nSQL\npsql -f x.sql`],
    ['from a name set in the same command', () => `Q='${DELETE}'; sqlite3 app.db "$Q"`],
    ['inside a container', () => `docker exec pg psql -U a -c "${DROP}"`],
    ['from a script with a real database', () => python(`'/Users/example/app.db'`, DELETE)],
    ['from a script with a file that already stands there', () => python(`'${at('there.db')}'`, DELETE)],
    ['from a script that gives the call a second name', () => `python3 - <<'PY'\nimport sqlite3\nc = sqlite3.connect('/Users/example/app.db')\nf = c.execute\nf('${DROP}')\nPY`],
    ['from a script in another language that does the same', () => `node - <<'JS'\nconst f = client.execute.bind(client);\nf('${DROP}');\nJS`],
    ['from a script that starts the database program', () => `python3 - <<'PY'\nimport subprocess\nsubprocess.run(['psql', '-c', '${DROP}'])\nPY`],
  ])('stays stopped %s', (_name, command) => { isStopped('template', command()); });

  it('the installed guard gives the same two answers', () => {
    goesOn('init', `git commit -m "remove ${DELETE}" && python3 x.py`);
    isStopped('init', `psql -c "${DROP}"`);
  });
});
