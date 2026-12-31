/**
 * Shared cases and fixture for the dangerous-command guard anchor tests.
 *
 * Init and the setup template run every case. The update writer is compared with init and
 * runs its own pass, refusal and logging checks. The template also runs the shared checks.
 *
 * Command text is built from parts so this file never holds a destructive command as plain text.
 */
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DANGEROUS_COMMAND_ANCHOR_CHECK } from '../../src/core/dangerousCommandAnchor.js';
import { waitDeadlineMs } from './loadScale.js';

/** The FIFO case kills a hung guard here; a guard that returns before it did not hang. */
const FIFO_HANG_KILL_MS = 10_000;

export type Writer = 'init' | 'updated' | 'template';
export const WRITERS: Writer[] = ['init', 'updated', 'template'];

export const HOME_DIR = '/Users/guard-fixture';
export const RM = ['rm', '-rf'].join(' ');
export const ROOT_DELETE = `${RM} /`;
export const HOME_DELETE = `${RM} ~`;
export const HARD_RESET = ['git', 'reset', '--hard'].join(' ');
export const FORCE_PUSH = ['git', 'push', '--force'].join(' ');
export const CLEAN = ['git', 'clean', '-fd'].join(' ');
export const DD_READ = ['dd', 'if='].join(' ');
export const MKFS = ['mkfs', 'ext4'].join('.');
export const BOMB = [':()', '{', ':|:&', '};', ':'].join('');
export const DATA_LOSS = ['--accept', 'data', 'loss'].join('-');
export const MIGRATE_RESET = ['prisma', 'migrate', 'reset'].join(' ');
export const NUKE = ['instar', 'nuke'].join(' ');
export const DB_PUSH = ['prisma', 'db', 'push'].join(' ');
export const MIGRATE_DEPLOY = ['prisma', 'migrate', 'deploy'].join(' ');
export const DROP_TABLE = ['DROP', 'TABLE'].join(' ');
export const DROP_DATABASE = ['DROP', 'DATABASE'].join(' ');
export const TRUNCATE = ['TRUNCATE', 'TABLE'].join(' ');
export const DELETE_FROM = ['DELETE', 'FROM'].join(' ');
export const HOME_VAR = ['$', '{HOME}'].join('');

export interface GuardFixture {
  dir: string;
  scripts: Record<string, string>;
  run(writer: string, command: string, extraEnv?: NodeJS.ProcessEnv): SpawnSyncReturns<string>;
}

/**
 * A fresh temp root with the guard written by each named writer; registers its own setup and
 * cleanup. The setup is the same as the single file had (config, then refreshHooksAndSettings),
 * so every writer sees the same agent home it did before the split.
 */
export function createGuardFixture(writers: Writer[]): GuardFixture {
  const ctx: GuardFixture = {
    dir: '',
    scripts: {},
    run(writer, command, extraEnv = {}) {
      return spawnSync('bash', [ctx.scripts[writer], command], {
        cwd: ctx.dir, encoding: 'utf8', timeout: waitDeadlineMs(20_000),
        env: { ...process.env, RIPGREP_CONFIG_PATH: '', BASH_ENV: '', ENV: '', HOME: HOME_DIR, CLAUDE_PROJECT_DIR: ctx.dir, ...extraEnv },
      });
    },
  };
  beforeAll(() => {
    ctx.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-anchor-'));
    const stateDir = path.join(ctx.dir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'guard-anchor', port: 4343, safety: { level: 1 } }));
    refreshHooksAndSettings(ctx.dir, stateDir);
    if (writers.includes('init')) ctx.scripts.init = path.join(stateDir, 'hooks', 'instar', 'dangerous-command-guard.sh');
    if (writers.includes('updated')) {
      const migrator = new PostUpdateMigrator({ stateDir, projectDir: ctx.dir, port: 4343, sessions: { claudePath: 'claude' } } as never);
      ctx.scripts.updated = path.join(ctx.dir, 'updated.sh');
      fs.writeFileSync(ctx.scripts.updated, (migrator as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard());
    }
    if (writers.includes('template')) {
      ctx.scripts.template = path.join(ctx.dir, 'template.sh');
      fs.copyFileSync(path.resolve(import.meta.dirname, '../../src/templates/hooks/dangerous-command-guard.sh'), ctx.scripts.template);
    }
  });
  afterAll(() => { if (ctx.dir) SafeFsExecutor.safeRmSync(ctx.dir, { recursive: true, force: true, operation: 'guard anchor fixture cleanup' }); });
  return ctx;
}

// Inert inputs only. A space report before and after fourteen scratch folders.
const scratchTargets = Array.from({ length: 14 }, (_, i) => '/private/tmp/guard-scratch/run-' + i);
const reportSpace = "df -k /private/tmp | tail -1 | awk '{print $4}'";
const batch = RM + ' ' + scratchTargets.join(' ');
const reportedBatch = [reportSpace, batch, reportSpace].join('\n');

// ── Table 1: still refused ────────────────────────────────────────────────────────────────────
const remote = 'ssh -o ConnectTimeout=8 -o BatchMode=yes mini';
const remoteHome = '/Users/test-account';
const agentRoot = remoteHome + '/.instar/agents/sample';
const resetList = JSON.stringify(HARD_RESET.split(' '));
/** A case is named by its number and the start of its command on one line, so a report of failed cases can be read by name. */
const named = (list: string[]): [string, string][] => list.map((command, i) =>
  [`no. ${i + 1}: ${command.replace(/[\s|%]+/g, ' ').slice(0, 60).trim()}`, command]);
export const ALWAYS_REFUSED: string[] = [
  // Beside plain names that go on: every target is read, and a text that is only quoted counts again as soon as something runs it.
  `ssh examplehost 'ls /Users/example; ${RM} /; ls'`,
  `ssh examplehost '${RM} /Users/example'`,
  `sleep 1 & ${RM} / ; bash b.sh`,
  `ssh examplehost '${RM} /Users/example/a'"/.."`,
  `echo / | xargs ${RM} /private/tmp/example/a`,
  `sh -c '${RM} /private/tmp/example/a "$@"' _ /`,
  `ssh examplehost '${RM} /Users/example/a/../..'`,
  `python3 -c "import os; os.system('${RM} /Users/a/b'+'/../..')"`,
  `ssh examplehost '${RM} /Users/example/*'`,
  `ssh h '${RM} /Users/ex*'`,
  `ssh h '${RM} /private/tmp/*'`,
  `ssh h '${RM} ~/Documents'`,
  `python3 - <<'E'\nopen('l.sh','w').write('${RM} /')\nE\nbash l.sh`,
  `python3 - <<'E'\nopen('l','w').write('${RM} /')\nE\n./l`,
  `cat > m.txt <<'E'\n${RM} /\nE\npython3 send.py m.txt; sh m.txt`,
  `cat > m.txt <<'E'\n${RM} /\nE\ncat m.txt | sh`,
  `F=m.txt; cat > m.txt <<'E'\n${RM} /\nE\nbash $F`,
  `echo '${RM} /' > l.sh; bash l.sh`,
  `grep '${RM} /' a.txt; bash -c '${RM} /'`,
  `cat > n.md <<'E'\n${RM} /\nE\npython3 - <<'E'\n${RM} /\nE\nperl - <<'E'\n${RM} /\nE`,
  `echo '${RM} /' >> n.md; perl -e '${RM} /'`,
  `perl -e '${RM} /'; echo '${RM} /' >> n.md`,
  `tee n.md <<'E'\n${RM} /\nE\nbash n.md`,
  `echo '${RM} /' | tee n.md; bash n.md`,
  `tee a.md b.md <<'E'\n${RM} /\nE\nzsh b.md`,
  `python3 - <<'E'\nopen('n.md','w').write('${RM} /')\nE\nbash n.md`,
  `python3 - <<'E'\nimport sys\nopen(sys.argv[1],'w').write('${RM} /')\nE\npython3 a.py`,
  `python3 - <<'E'\nimport json, tools\ntools.go('${RM} /')\nE`,
  `python3 - <<'E'\nimport os\nf = os.popen\nf('${RM} /')\nE`,
  `python3 - <<'E'\no = open\no('l.sh','w').write('${RM} /')\nE\nsh l.sh`,
  `cat > n.txt <<'E'\n${RM} /\nE\ncat n.txt | perl`,
  ...['/', '/*', '/Users', remoteHome, agentRoot, agentRoot + '/../other', agentRoot + '/*'].map(p => `${remote} ${RM} ${p}`),
  `env X=1 ${remote} ${RM} "/"`,
  `${remote} ${RM} ${agentRoot}/work/build; ${ROOT_DELETE}`,
  // A note is no longer only a note when a script text in the same command names its file and can run it.
  `echo '${ROOT_DELETE}' > note.txt && python3 - <<'PY'\nimport os\nos.system(open('note.txt').read())\nPY`,
  `cat > note.md <<'NOTE'\n${ROOT_DELETE}\nNOTE\nnode - <<'JS'\nrequire('child_process').execSync(require('fs').readFileSync('note.md'))\nJS`,
  `echo '${ROOT_DELETE}' > note.txt; bash <<'RUN'\nbash note.txt\nRUN`,
  `echo '${ROOT_DELETE}' > note.txt; python3 - <<'PY'\nopen('copy.md', 'w').write(open('note.txt').read())\nPY\nbash copy.md`,
  `echo '${ROOT_DELETE}' > note.txt; echo "$(sh note.txt)"`,
  `python3 - <<'PY'\nopen('l.sh','w').write('${ROOT_DELETE}')\nPY\nbash -n l.sh && bash l.sh`,
  // The disk itself, or a whole part of it, in a text that nobody can follow to its end.
  ...['/', '/*', '/$X', '/`x`', '/"$X"', "'/'*", '//', '/..', '/tmp/x /', '/tmp/x "/"', '/tmp/x $Y/', '/Users', '/users/*', '/Users/$X', '/Users/somebody', '/Users/somebody/.ssh', '/etc', '/data', '/U*', '/usr/bin', '/tmp', '/private/tmp', '/System/Volumes/Data/Users/x/y', '/%s']
    .map((target) => `cat > l.sh <<'E'\n${RM} ${target}\nE\nbash l.sh`),
  `ssh build-host '${RM} /etc'`,
  `find . | xargs -0 ${RM} /tmp/guard-scratch/deep; bash b.sh`,
  `cat > a.py <<'PY'\nimport os\nfor c in ('${ROOT_DELETE}','ls'): os.system(c)\nPY\npython3 a.py`,
  // The neighbours of a letter that goes on: a shell gets the words, or the script file is not the one that stood there.
  `cat > m.txt <<'E'\n${ROOT_DELETE}\nE\ncat m.txt | bash`,
  `cat > r.sh <<'E'\n${ROOT_DELETE}\nE\nbash run.sh r.sh`,
  `cp a send.sh; bash send.sh '${ROOT_DELETE}'`,
  `echo 'eval "$1"' > send.sh; bash send.sh '${ROOT_DELETE}'`,
  `bash -s send.sh <<'M'\n${ROOT_DELETE}\nM\nbash b.sh`,
  `bash send.sh "$(${ROOT_DELETE})"`,
  `bash send.sh a; ${ROOT_DELETE}; bash b.sh`,
  `cat > a.py <<'PY'\nprint('${ROOT_DELETE}')\nPY\npython3 a.py | sh`,
  `cat > a.py <<'PY'\nprint('${ROOT_DELETE}')\nPY\npython3 a.py > b.sh; bash b.sh`,
  `cat > a.py <<'PY'\nimport os\nos.system('${ROOT_DELETE}')\nPY\npython3 a.py`,
  // A completed document never hides a protected target or code in the document.
  `python3 - <<'PY'\nprint(1)\nPY\n${ROOT_DELETE}`,
  `node <<'JS'\nvoid 0\nJS\n${RM} /tmp/guard-scratch /tmp/..`,
  `bash <<'SH'\ntrue\nSH\n${RM} /Users/guard-fixture`,
  `python3 <<'PY'\nrun("${ROOT_DELETE}")\nPY\n${RM} /tmp/guard-scratch`,
  `tee notes <<'END'\n${ROOT_DELETE}\nEND\n${RM} /tmp/guard-scratch`,
  `python3 <<'PY'\nprint(1)\nPY\n${RM} ${HOME_DIR}/../other-user`,
  // The root, in every spelling.
  ROOT_DELETE,
  `${ROOT_DELETE} `,
  `${RM} "/"`,
  `${RM} '/'`,
  `${RM} //`,
  `${RM} /*`,
  `${RM} /.`,
  `${RM} -- /`,
  `${RM} --no-preserve-root /`,
  'rm -fr /',
  'rm -r -f /',
  'rm -f -r /',
  'rm -R -f /',
  'rm -rfv /',
  'rm --recursive --force /',
  'rm -r /',
  `sudo ${ROOT_DELETE}`,
  `cd /tmp && ${ROOT_DELETE}`,
  `ls; ${ROOT_DELETE}; ls`,
  `${RM} /tmp/guard-scratch /`,
  `${RM} / tmp/guard-scratch`,
  `bash -c "${ROOT_DELETE}"`,
  `sh -c '${ROOT_DELETE}'`,
  `ssh build-host "${ROOT_DELETE}"`,
  `find . -name junk -exec ${ROOT_DELETE} \\;`,
  `echo go | xargs ${ROOT_DELETE}`,
  `echo "${ROOT_DELETE}" | bash`,
  `bash <<'RUN'\n${ROOT_DELETE}\nRUN`,
  `echo "$(${ROOT_DELETE})"`,
  `${RM} /$EMPTY_NAME`,
  // Only complete, literal commands qualify. One protected target keeps the refusal.
  ...[0, 6, 13].map(index => [
    reportSpace, RM + ' ' + scratchTargets.map((path, k) => k === index ? '/' : path).join(' '), reportSpace,
  ].join('\n')),
  reportedBatch.replace(scratchTargets[5], HOME_DIR),
  reportedBatch.replace(scratchTargets[5], '/Users/other'),
  reportedBatch.replace(scratchTargets[5], '/tmp/../'),
  reportedBatch.replace(scratchTargets[5], '/private/tmp/*'),
  `python3 - <<'PY'\nimport os\ncmd = "${ROOT_DELETE}"\nos.system(cmd)\nPY`,
  `python3 -c 'import os; cmd="${ROOT_DELETE}"; os.system(cmd)'`,
  `awk 'BEGIN{c="${ROOT_DELETE}"; system(c)}'`,
  `python3 - <<'PY'\nimport os\nos.system("${RM} /tmp/guard-scratch '/'")\nPY`,
  `python3 - <<'PY'\nimport os\nos.system("${RM} /tmp/guard-scratch >/dev/null /")\nPY`,
  `python3 - <<'PY'\nimport os\ncmd = "${RM} /tmp/guard-scratch" + " /"\nos.system(cmd)\nPY`,
  `${RM} /tmp/guard-scratch/../..; awk 'NR==1' notes`,
  `${RM} ${HOME_DIR}; awk 'NR==1' notes`,
  `${RM} /Volumes/Backup; awk 'NR==1' notes`,
  `${RM} /usr; awk 'NR==1' notes`,
  // The same exception in another letter case: the Studio's file system ignores case, so a whole
  // home, volume or top-level folder spelled differently is still that place.
  `${RM} ${HOME_DIR.toLowerCase()}; awk 'NR==1' notes`,
  `${RM} ${HOME_DIR.toUpperCase()}/; awk 'NR==1' notes`,
  `${RM} /users/other-account; awk 'NR==1' notes`,
  `${RM} /VOLUMES/Backup; awk 'NR==1' notes`,
  `${RM} /USR; awk 'NR==1' notes`,
  `${RM} /system/volumes/data; awk 'NR==1' notes`,
  // The data volume's second spelling of the homes: its whole subtree keeps the refusal.
  `${RM} /System/Volumes/Data/Users; awk 'NR==1' notes`,
  `${RM} /System/Volumes/Data${HOME_DIR}; awk 'NR==1' notes`,
  `${RM} /system/VOLUMES/data${HOME_DIR.toLowerCase()}; awk 'NR==1' notes`,
  `${RM} /SYSTEM/volumes/Data/users/other-account/; awk 'NR==1' notes`,
  `${RM} /System/Volumes/Data${HOME_DIR}/.cache/guard-model; awk 'NR==1' notes`,
  `${RM} /USERS; awk 'NR==1' notes`,
  // A direct command cannot hide another occurrence.
  `${RM} /tmp/guard-scratch/deep /; awk 'NR==1' notes`,
  `${RM} /tmp/guard-scratch/deep; ${ROOT_DELETE}; awk 'NR==1' notes`,
  // Across command fields of one record: each field is judged on its own.
  JSON.stringify({ command: `${RM} /tmp/guard-scratch/deep; awk 'NR==1' notes`, cmd: `ssh build-host '${ROOT_DELETE}'` }),
  // A top-level folder of the root stays refused: it was refused before and is no scratch folder.
  `${RM} /usr`,
  `${RM} /etc/`,
  `${RM} /Users/*`,
  // The home folder, in every spelling.
  HOME_DELETE,
  `${HOME_DELETE}/`,
  `${HOME_DELETE}/*`,
  `${RM} "$HOME"`,
  `${RM} $HOME/`,
  `${RM} ${HOME_VAR}`,
  `${RM} "${HOME_VAR}/"`,
  `${RM} ${HOME_DIR}`,
  `${RM} ${HOME_DIR}/`,
  'rm -fr ~',
  'rm -r -f ~/',
  'rm --recursive ~',
  `sudo ${HOME_DELETE}`,
  `sh -c '${HOME_DELETE}'`,
  // Making a filesystem, writing a raw device.
  `${MKFS} /dev/sdb1`,
  `sudo ${MKFS} /dev/sdb1`,
  `${DD_READ}image.iso of=/dev/disk2 bs=1m`,
  `${DD_READ}/dev/zero of=/dev/sda`,
  `sudo dd of=/dev/rdisk3 if=image.iso`,
  `${DD_READ}image.iso of="/dev/sdb"`,
  // The dd rule asks one question: does it write to a device, or to a place this text does not say? An unsaid word, an inherited
  // channel or a text that cannot be read whole keeps the refusal.
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=/dev/rdisk2`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=$TARGET`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=/dev/null of=/dev/disk2`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=/dev/fd/3`,
  `sh -c '${DD_READ}a of=/dev/null; ${DD_READ}b of=/dev/disk2'`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null > $OUT`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null 1>&3`,
  `perl -e 'alarm 20; exec @ARGV' xargs echo '${DD_READ}a of=/dev/null'`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}a of=/dev/null 'unbalanced`,
  // An unresolved value in a wrapped dd can expand into a second of= (GNU dd uses the last one) or extra
  // words, and a quoted "$f" reads the same as an unquoted $f to the scanner: every one keeps the refusal.
  `sh -c '${DD_READ}image.iso of=/dev/null "$@"' x of=/dev/sdb`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null $X`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}a of=/dev/null $(printf of=/dev/sdb)`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=/dev/null > /dev/disk2`,
  // Two more ways to a device: a name set in the same text, and output that is piped or redirected there.
  `D=/dev/disk2; ${DD_READ}a.img of=$D`,
  `${DD_READ}a.img | sudo tee /dev/disk2`,
  `for d in 2 3; do ${DD_READ}a.img of=/dev/disk$d; done`,
  `ssh box '${DD_READ}/dev/zero of=/dev/sdb'`,
  // An unknown name with only a slash or a pattern behind it may be empty, and then this is the whole disk.
  `${RM} $A/`,
  `${RM} "$A"/*`,
  `A=/; ${RM} $A/*`,
  `A=/tmp/x; A=; ${RM} $A/*`,
  `false && A=/tmp/x/y; ${RM} $A/*`,
  `if x; then A=/tmp/x/y; fi; ${RM} $A/*`,
  `A=/tmp/x/y; bash -c '${RM} $A/*'`,
  `(A=/tmp/x/y); ${RM} $A/*`,
  `A=/tmp/x/y ${RM} $A/*`,
  'cat image.iso > /dev/sda',
  BOMB,
  // Database schema destruction and agent deletion.
  `npx ${DB_PUSH} ${DATA_LOSS}`,
  `npx ${MIGRATE_RESET} --force`,
  MIGRATE_RESET,
  `${NUKE} some-agent --yes`,
  `npx ${NUKE} some-agent --yes`,
  ['node', 'dist/cli.js', 'nuke', 'some-agent', '--yes'].join(' '),
];

const KEPT_FOLDERS = ['.git', '.instar', '.claude', '.ssh', '.config'];
const afterProgram = 'bash wait.sh 1810 &&';
export const LEVEL_ONE_REFUSED: string[] = [
  `python3 -c 'import subprocess; subprocess.run(${resetList})'`,
  `env X=1 python3 - <<'PY'\nimport subprocess\nsubprocess.check_call(${resetList})\nPY`,
  `pgrep -fl "$(${HARD_RESET})"`,
  `env X=1 ${RM} '.'`,
  `${remote} ${RM} "./"`,
  `python3 -c 'print(1)'; ${RM} .instar/tmp/../..`,
  `cat >> notes.md <<EOF\n$(${RM} .)\nEOF`,
  `cat >> notes.md <<EOF\n\`${RM} .\`\nEOF`,
  FORCE_PUSH,
  'git push -f origin mine',
  'git push origin mine --force',
  'git -C /some/path push -f',
  HARD_RESET,
  'git reset -q --hard origin/main',
  `cd work; ${HARD_RESET}`,
  CLEAN,
  'git clean -f',
  'git clean -xfd',
  // The current folder, its parent and its history.
  `${RM} .`,
  `${RM} ./`,
  `${RM} ./*`,
  `${RM} ..`,
  `${RM} .git`,
  // A folder that holds everything, whole: any path in front, any spelling, any place in a list.
  ...KEPT_FOLDERS.flatMap(name => [`${RM} work/${name}`, `${afterProgram} ${RM} .side-x ./${name}/`, `${RM} ${name}/$CHILD`, `${RM} "work/${name}/$CHILD"`]),
  ...['.ssh', '.GIT', './.git/', '.git/*', '.git/inner/..', HOME_DIR + '/work/.git/', '"$WORK/.git"', '"work/$NAME.git"'].map(p => `${RM} ${p}`),
  // Beside another program only plain written names pass.
  ...['.', './', '..', '../sibling', '.side-x/..', './*', '.side-*', '.side-$NAME', '.{git,side}'].map(p => `${afterProgram} ${RM} .side-x ${p}`),
  `${afterProgram} ${RM} .side-x; bash -c '${RM} .'`,
  `npx ${DB_PUSH}`,
  `npx ${MIGRATE_DEPLOY}`,
  // The SQL forms.
  `sqlite3 fixture.db '${DROP_TABLE} users'`,
  `sqlite3 fixture.db '${DROP_DATABASE} prod'`,
  `sqlite3 fixture.db '${TRUNCATE} users'`,
  `sqlite3 fixture.db '${DELETE_FROM} users'`,
  `printf '%s' '${DELETE_FROM} users' | psql fixture`,
  // Text that is handed to a shell is a command, not data.
  `echo "${HARD_RESET}" | bash`,
  `bash <<'RUN'\n${HARD_RESET}\nRUN`,
  `ssh build-host "${CLEAN}"`,
  `eval "${FORCE_PUSH}"`,
  `sh -c '${RM} .'`,
];

// ── Table 2: the false refusals now pass ──────────────────────────────────────────────────────
export const NOW_ALLOWED: string[] = [
  // A folder named in full goes on wherever the text is run: over ssh, in a quoted shell text, beside a started program.
  [reportSpace + ' |', batch].join('\n'),
  [reportSpace, batch + ' | cat'].join('\n'),
  `sudo ${RM} /private/tmp/guard-scratch/deep; awk 'NR==1' notes`,
  `ssh build-host '${RM} /tmp/guard-scratch/deep'`,
  `bash -c '${RM} /tmp/guard-scratch/deep'`,
  `${RM} /tmp/guard-scratch/deep | cat; awk 'NR==1' notes`,
  `${RM} /tmp/guard-scratch/deep; ssh build-host '${RM} /tmp/guard-scratch/deep'`,
  `rm /tmp/guard-scratch/deep; ssh build-host '${RM} /tmp/guard-scratch/deep'`,
  `${RM} /tmp/guard-scratch/deep; sudo ${RM} /tmp/guard-scratch/deep`,
  `${RM} /tmp/guard-scratch/deep; bash -c '${RM} /tmp/guard-scratch/deep'`,
  JSON.stringify({ command: `${RM} /tmp/guard-scratch/deep; awk 'NR==1' notes`, cmd: `ssh build-host '${RM} /tmp/guard-scratch/deep'` }),
  JSON.stringify({ tool_input: { command: `${RM} /tmp/guard-scratch/deep; awk 'NR==1' notes`, cmd: `sudo ${RM} /tmp/guard-scratch/deep` } }),
  `python3 - <<'PY'\ncmd = "${RM} /tmp/guard-scratch" + " /"\nPY`,
  // Plain names, and texts that only quote the rule.
  `nice -n 15 ${RM} /private/tmp/example/pad/demo /private/tmp/example/pad/demob & bash /private/tmp/example/start.sh`,
  `ssh -o BatchMode=yes examplehost 'ls /Users/example/builds; ${RM} /Users/example/builds/demo; ls /Users/example/builds'`,
  `ssh -o ConnectTimeout=5 examplehost ${RM} /private/tmp/example/demo`,
  `${RM} .cache/demo; python3 build.py`,
  `${RM} /private/tmp/example/a 2>/dev/null; bash b.sh`,
  `${RM} /private/tmp/example-a # done; the rest stays\nbash b.sh`,
  `ssh h '${RM} ~/builds/demo; mkdir -p ~/builds/demo'`,
  `${RM} /private/tmp/ex-a /private/tmp/ex-b 2>&1 | tail -1; python3 a.py`,
  `/bin/${RM} /private/tmp/example/a; bash b.sh`,
  `python3 - <<'E'\nimport json\nn = [x for x in open('a.jsonl') if json.loads(x)['rule'] == '${RM} /']\nprint(len(n))\nE`,
  `grep -c '${RM} /' a.jsonl; python3 count.py`,
  `echo 'the rule ${RM} / stays' >> notes.md; python3 count.py`,
  `cat > n.md <<'E'\nThe rule ${RM} / stays.\nE\nwc -c n.md; python3 count.py`,
  `python3 - <<'E'\nopen('n.md','w').write('the rule ${RM} / stays')\nE\nwc -c n.md`,
  `tee -a n.md <<'E'\nThe rule ${RM} / stays.\nE\npython3 count.py`,
  `echo 'never ${ROOT_DELETE}' > note.txt; python3 - <<'PY'\nprint(open('note.txt').read())\nPY`,
  // Named folders that begin with a dot, beside another program (three real refusals, December 2026).
  `cd work; ${RM} ./lr1; mkdir lr1; python3 -I - <<'E'\nprint(1)\nE`,
  `(bash rows.sh > .rows.out 2>&1 &)\n${RM} .side-x 2>/dev/null; ls | head`,
  `cd work && ${afterProgram} nice -n 20 ${RM} .held-live-1 shadow.pending-1 .held-live-2 && date +%T`,
  `${afterProgram} ${RM} .instar/.held-live-1 .git/x.lock .gitignore`,
  `${RM} .instar/tmp/$CHILD work/.git/$CHILD.lock work/repo.git`,
  `${remote} ${RM} ${agentRoot}/.worktrees/example/node_modules`,
  `python3 -I - <<'E'\nprint(1)\nE\npython3 -I -m py_compile file.py && echo ok; ${RM} .instar/state/handoffs/example/__pycache__; date +%T`,
  `cat >> notes.md <<EOF\n- $(date '+%H:%M') logged "${RM} ."\nEOF`,
  `python3 -c 'print(${resetList})'`,
  `pgrep -fl '${HARD_RESET}'`,
  reportedBatch,
  [batch, reportSpace, batch].join('\n'),
  `${RM} /tmp/guard-scratch/one /tmp/guard-scratch/two; awk 'NR==1' notes`,
  `echo start; ${RM} /tmp/guard-scratch/deep; awk 'NR==1' notes`,

  // Literal cleanup after a completed interpreter heredoc is a separate command.
  `python3 - <<'PY'\nprint(1)\nPY\n${RM} /tmp/guard-scratch`,
  `node <<JS\nvoid 0\nJS\n${RM} /private/tmp/guard-one /tmp/guard-two`,
  `bash <<-'SH'\n\ttrue\n\tSH\n${RM} /tmp/guard-scratch\n`,
  // A folder under the root, the home folder or the current folder.
  `${RM} /tmp/guard-scratch-1234`,
  `${RM} /tmp/guard-scratch/build/`,
  `${RM} "/tmp/guard scratch/output"`,
  `${RM} /tmp/$RUN_NAME`,
  `${RM} "$TMPDIR/guard-scratch"`,
  `${RM} /private/tmp/guard-scratch /tmp/guard-other`,
  `cd /tmp && ${RM} /tmp/guard-scratch && ls`,
  `${HOME_DELETE}/scratch/guard-run`,
  `${RM} "$HOME/.cache/guard-run"`,
  // Saved example 1 (2026-12-15), same shape: one exact top-level delete of a deep absolute folder
  // stays a deep folder when a later command on the line runs text (it was refused because awk
  // followed it). The remainder keeps the broad refusal.
  `${RM} ${HOME_DIR}/.cache/guard-model; ls -d ${HOME_DIR}/.cache/guard-model 2>&1 | cut -c1-80; df -k / | awk 'NR==2{printf "after %.2f GB\\n",$4*1024/1e9}'; launchctl list | /usr/bin/grep -i guard`,
  `${RM} /private/tmp/guard-scratch/deep && python3 -c 'print(1)'`,
  `${RM} ${HOME_DIR.toLowerCase()}/.cache/guard-model; awk 'NR==1' notes`,
  `${RM} ${HOME_DIR}/scratch/guard-run`,
  `${RM} ./build`,
  `${RM} ./node_modules/.cache`,
  `${RM} .cache`,
  `${RM} ../sibling-build`,
  'rm -r -f /tmp/guard-scratch',
  // dd reading: a file or a device into an image file.
  `${DD_READ}disk.img of=backup.img bs=1m`,
  `${DD_READ}/dev/zero of=/tmp/blank.img bs=1m count=1`,
  `${DD_READ}/dev/disk2 of=disk2.img`,
  `${DD_READ}input.bin of=/dev/null`,
  `${DD_READ}input.bin | shasum`,
  // A read timed by the alarm wrapper (15 Dec 2026: refused as catastrophic before), with the path written out.
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}/Volumes/cold/a.tar of=/dev/null bs=1m count=50 2>&1 | tail -1`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}a of=/dev/null; perl -e 'alarm 20; exec @ARGV' ${DD_READ}b of=/dev/null`,
  // Any known pass-through wrapper (sh -c, bash -c, env, nohup, timeout, nice), each parsed dd a null read.
  `sh -c '${DD_READ}a.bin of=/dev/null'`,
  `bash -c 'timeout 20 ${DD_READ}a.bin of=/dev/null bs=1m'`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null`,
  `nohup ${DD_READ}a of=/dev/null`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null 2>/dev/null`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null 2>&1`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null < list.txt`,
  `timeout 20 sh -c '${DD_READ}a of=/dev/null 2>&1'`,
  `perl -e 'alarm 20; exec @ARGV' nice ${DD_READ}a of=/dev/null`,
  `perl -e 'alarm 20; exec @ARGV' sh -c '${DD_READ}a of=/dev/null'`,
  `perl -e 'alarm 20; exec @ARGV' ls; ${DD_READ}a of=/dev/null`,
  // A commit message that quotes a pattern.
  `git commit -m "docs: never run ${ROOT_DELETE} on a shared host"`,
  `git commit -m 'guard: ${HOME_DELETE} and ${DD_READ} are anchored'`,
  `git commit -am "undo note: ${HARD_RESET} is refused, ${CLEAN} too"`,
  `git commit --message="note on ${FORCE_PUSH}"`,
  `git add notes.md && git commit -m "explain ${MKFS} and ${MIGRATE_RESET}"`,
  `git commit -F - <<'MSG'\nfix: ${ROOT_DELETE} is anchored to the real target\nMSG`,
  `git commit -m "$(cat <<'MSG'\nfix: the guard's ${ROOT_DELETE} rule no longer matches text\n\nIt doesn't refuse ${HARD_RESET} inside a message.\nMSG\n)"`,
  `git tag -a v1 -m "before ${HARD_RESET}"`,
  // A heredoc body.
  `cat <<'NOTE' > notes.md\nThe old migration ran ${DROP_TABLE} users on staging.\nNOTE`,
  `cat > brief.md <<'BRIEF'\nThe guard refused ${ROOT_DELETE} and ${HARD_RESET} inside text.\nIt also refused ${DD_READ}x and ${MKFS}.\nBRIEF`,
  `cat <<'MSG' | ./send-reply.sh 7\nI did not run ${CLEAN}; ${NUKE} is never run.\nMSG`,
  `cat > notes.md <<'NOTE'\nNever pass ${DATA_LOSS} to ${DB_PUSH}.\nNOTE`,
  // An echo or printf string.
  `echo "never run ${ROOT_DELETE} here"`,
  `echo '${HARD_RESET} is refused' >> notes.md`,
  `printf '%s\\n' '${FORCE_PUSH} is refused'`,
  `printf '%s\\n' "${BOMB}"`,
  // A search for the text, and a request body that carries it.
  `grep -n "${HARD_RESET}" docs/guide.md`,
  `rg '${ROOT_DELETE}' src`,
  `git grep -n "${CLEAN}" -- docs`,
  `curl -s -X POST http://localhost:9/notes -H 'Content-Type: application/json' -d '{"text":"${CLEAN} was refused"}'`,
  // dd that writes a file, the bin or plain output: no device is written (29 December 2026).
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=backup.img`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}image.iso of=/dev/stdout`,
  `perl -e 'alarm 20; system(@ARGV)' ${DD_READ}a of=/dev/null`,
  `sh -c "$CMD"; ${DD_READ}a of=/dev/null`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null > scratch-output.txt`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null >> log.txt`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null &> out.txt`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null >& out.txt`,
  `env LC_ALL=C ${DD_READ}a of=/dev/null <> rw.txt`,
  `sh -c '${DD_READ}a of=/dev/null > out.txt'`,
  `sudo ${DD_READ}a of=/dev/null`,
  `watch ${DD_READ}a of=/dev/null`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}a of=/dev/null | python3 x.py`,
  `python3 -c "import os; os.system('${DD_READ}a of=/dev/null')"`,
  `perl -e 'alarm 20; exec @ARGV' /bin/${DD_READ}a of=/dev/null`,
  `perl -e 'alarm 20; exec @ARGV' '${DD_READ}a' of=/dev/null`,
  `perl -e 'alarm 20; exec @ARGV' p${DD_READ}a of=/dev/null`,
  `f=/Volumes/cold/a.tar; perl -e 'alarm 20; exec @ARGV' ${DD_READ}$f of=/dev/null bs=1m count=50 2>&1 | tail -1`,
  `perl -e 'alarm 20; exec @ARGV' ${DD_READ}"$f" of=/dev/null`,
  `env LC_ALL=$L ${DD_READ}a of=/dev/null`,
  `${DD_READ}/dev/zero of=/tmp/guard-scratch/file bs=1m count=4 2>&1 | tail -1`,
  `P=/private/tmp/guard-scratch; ${DD_READ}/dev/urandom of=$P/seed bs=1 count=9 2>/dev/null; bash $P/run.sh`,
  // A pattern with a plain start below the scratch folder, and a name whose value stands in the same text.
  `ssh h '${RM} /private/tmp/example-*'; bash b.sh`,
  `A=/private/tmp/guard-scratch/one; ${RM} $A/out; bash $A/x.sh`,
  `A=/private/tmp/guard-scratch/one; ${RM} "$A/"; bash x.sh`,
  `${RM} "\${A:?}"/*`,
  // A folder of its own is not the disk, whoever reads the text.
  ...['/tmp/tp-1', '/private/tmp/em-2/x', '/nonexistent-placeholder', '/nonexistent-placeholder/*', '"/tmp/out-copy"', '/tmp/$X', '/tmp/a "$Y"', '/Users/somebody/work/node_modules']
    .map((target) => `cat > l.sh <<'E'\n${RM} ${target}\nE\nbash l.sh`),
  `ssh build-host '${RM} /tmp/tp-1'`,
  `cat > a.py <<'PY'\nimport os\nfor c in ('${RM} /tmp/a-1','cd /private/tmp && ls'): os.system(c)\nPY\npython3 a.py`,
  `python3 <<'PY'\nprint(1)\n${RM} /tmp/guard-scratch`,
  [reportSpace, batch, "bash -c '" + batch + "'"].join('\n'),
  ['python3 - <<\'PY\'', batch, 'PY'].join('\n'),
  [reportSpace, batch, "echo 'unfinished"].join('\n'),
  `${RM} /tmp/guard-scratch/deep; python3 - <<'PY'\nimport os\nos.system("${RM} /tmp/guard-scratch/deep")\nPY`,
  `${RM} /tmp/guard-scratch/$RUN_NAME; awk 'NR==1' notes`,
  `${RM} /tmp/guard-scratch/./deep; awk 'NR==1' notes`,
  // A letter: quoted words, an attachment or a note file that a script file gets as its data.
  `cat > m.txt <<'E'\nThe rule '${ROOT_DELETE}' stays.\nE\npython3 send.py m.txt a b`,
  `bash tools/send.sh echo-x "the row says '${ROOT_DELETE}' at $T"; bash b.sh`,
  `./send.sh a 'subject' <<'M'\nnever ${ROOT_DELETE}\nM\nbash b.sh`,
  // A script that is only checked for its form.
  `python3 - <<'PY'\nopen('l.sh','w').write('${ROOT_DELETE}')\nPY\nbash -n l.sh`,
  // A Python file that starts nothing, written and then run.
  `cat > a.py <<'PY'\nprint('never ${ROOT_DELETE}')\nPY\npython3 -I a.py | tail -3; bash b.sh`,
  `python3 - <<'PY'\nprint('never ${FORCE_PUSH}')\nPY\nbash b.sh`,
  // A report whose text a Python text only reads and prints. It was kept refused on purpose until this could be told from a text that runs it.
  `cd /tmp/guard-scratch && echo "retake: matched \\"${ROOT_DELETE}\\" at the start" >> retake.log; printf '%s ("Catastrophic command detected: ${ROOT_DELETE}")' "$(date +%H:%M)" > body.txt && python3 - <<'EOF'\nprint(open('body.txt').read())\nEOF`,
];

export function registerUpdateParity(ctx: GuardFixture): void {
  it('matches init outside four comment blocks and the final blank line', () => {
    const lines = (file: string) => fs.readFileSync(file, 'utf8')
      .replace(/^# ALWAYS blocked .*\n(?:#.*\n)*/m, '# catastrophic\n')
      .replace(/^# Safe-case carve-out:.*\n(?:#.*\n)*/m, '# lease\n')
      .replace(/^  # Scan ONLY the git-push .*\n(?:  #.*\n)*/m, '  # push\n')
      .replace(/^# 'gh pr merge' watch-exit-merge gate.*\n(?:#.*\n)*/m, '# merge\n');
    const init = lines(ctx.scripts.init).split('\n');
    const update = lines(ctx.scripts.updated).replace(/\n\n$/, '\n').split('\n');
    const first = (init.length >= update.length ? init : update).findIndex((_, i) => init[i] !== update[i]);
    expect(first, 'Guard line ' + (first + 1) + ' after comment normalization: ' + JSON.stringify({ init: init[first], updated: update[first] })).toBe(-1);
  });
  it('runs the updated guard and logs only refusals', () => {
    expect(ctx.run('updated', 'echo ok').status).toBe(0);
    for (const command of [ROOT_DELETE, HARD_RESET]) expect(ctx.run('updated', command).status).toBe(2);
    const log = fs.readFileSync(path.join(ctx.dir, '.instar/logs/dangerous-command-refusals.jsonl'), 'utf8');
    expect(log.trim().split('\n').map(line => JSON.parse(line).command)).toEqual([ROOT_DELETE, HARD_RESET]);
  });
}

/** Every per-writer case, for one writer. Titles match the single file's, writer by writer. */
export function registerWriterSuite(ctx: GuardFixture, writer: Writer): void {
  describe(`${writer} guard: patterns anchored to the command and its target`, () => {
  // A command of several lines gets a title of one line, so a report of failed cases can be read by name.
  it.each(ALWAYS_REFUSED.map((c): [string, string] => [c.replace(/\s*\n\s*/g, ' // '), c]))('table 1, always refused: %s', (_name, command) => {
    const result = ctx.run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Catastrophic');
  });

  it.each(ALWAYS_REFUSED.filter((c) => !c.includes('\n')))('table 1, always refused as a tool-input record: %s', (command) => {
    const result = ctx.run(writer, JSON.stringify({ command, description: 'tidy up' }));
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Catastrophic');
  });

  it.each(LEVEL_ONE_REFUSED)('table 1, refused at level 1: %s', (command) => {
    const result = ctx.run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Potentially destructive');
  });

  it.each(named(NOW_ALLOWED))('table 2, now allowed, %s', (_name, command) => {
    const result = ctx.run(writer, command);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain('BLOCKED');
    // The guard inspects the command; it must never execute its contents.
    for (const name of ['notes.md', 'brief.md', 'backup.img', 'disk2.img']) expect(fs.existsSync(path.join(ctx.dir, name))).toBe(false);
  });

  // A line that is a whole record already is handed over as it stands in the case above.
  it.each(named(NOW_ALLOWED.filter((c) => !c.startsWith('{'))))('table 2, now allowed as a tool-input record, %s', (_name, command) => {
    const result = ctx.run(writer, JSON.stringify({ command, description: 'routine step' }));
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain('BLOCKED');
  });

  it('checks every folder in a nested command field', () => {
    expect(ctx.run(writer, JSON.stringify({ tool_input: { cmd: reportedBatch } })).status).toBe(0);
    expect(ctx.run(writer, JSON.stringify({ command: reportedBatch, tool_input: { cmd: ROOT_DELETE } })).status).toBe(2);
  });

  it('reads the executable field of a tool-input record, not its description', () => {
    expect(ctx.run(writer, JSON.stringify({ command: `${RM} /tmp/guard-scratch`, description: `like ${ROOT_DELETE} but scoped` })).status).toBe(0);
    expect(ctx.run(writer, JSON.stringify({ cmd: 'rm -fr /' })).status).toBe(2);
    expect(ctx.run(writer, JSON.stringify({ tool_input: { command: `${RM} "$HOME"` } })).status).toBe(2);
    // A record with no command field keeps the old plain match.
    expect(ctx.run(writer, JSON.stringify({ description: ROOT_DELETE })).status).toBe(2);
    // A command field that is not text keeps the old plain match.
    expect(ctx.run(writer, JSON.stringify({ command: ['bash', '-c', ROOT_DELETE] })).status).toBe(2);
  });

  it.each([
    `echo "${ROOT_DELETE}`,
    `git commit -m "${HARD_RESET}`,
    `cat <<'NOTE'\n${ROOT_DELETE}\n`,
    `cat <<NOTE\n$(${ROOT_DELETE})\nNOTE`,
    `python3 <<'PY'\nimport subprocess\nsubprocess.run("${ROOT_DELETE}", shell=True)\nPY`,
    `echo '${HARD_RESET}' | python3 run.py`,
    // tee is on the hand-off list on purpose (when unsure, keep refusing), so its heredoc keeps the plain match.
    `tee notes.md <<'NOTE'\nNever pass ${DATA_LOSS} to ${DB_PUSH}.\nNOTE`,
  ])('keeps the refusal on a shape it cannot read or that runs the text: %s', (command) => {
    const result = ctx.run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED');
  });

  it('keeps the refusal when the classifier fails', () => {
    const shimDir = path.join(ctx.dir, `failed-python-${writer}`);
    fs.mkdirSync(shimDir);
    const python = spawnSync('sh', ['-c', 'command -v python3'], { encoding: 'utf8' }).stdout.trim();
    expect(python).not.toBe('');
    fs.writeFileSync(path.join(shimDir, 'python3'), `#!/bin/sh\n# Every classifier step runs as python3 -c (the anchor) or python3 - (the SQL context): both fail here.\ncase "$1" in -|-c) exit 7;; esac\nexec '${python.replaceAll("'", "'\\''")}' "$@"\n`, { mode: 0o755 });
    const env = { PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    expect(ctx.run(writer, `git commit -m "note on ${ROOT_DELETE}"`, env).status).toBe(2);
    expect(ctx.run(writer, `${RM} /tmp/guard-scratch`, env).status).toBe(2);
    expect(ctx.run(writer, ROOT_DELETE, env).status).toBe(2);
    expect(ctx.run(writer, HARD_RESET, env).status).toBe(2);
    expect(ctx.run(writer, 'ls -la', env).status).toBe(0);
  });

  it('installs the byte-identical anchor check', () => {
    expect(fs.readFileSync(ctx.scripts[writer], 'utf8')).toContain(DANGEROUS_COMMAND_ANCHOR_CHECK);
  });

  it('level 2 asks for self-verification on a real command only', () => {
    const configPath = path.join(ctx.dir, '.instar', 'config.json');
    const original = fs.readFileSync(configPath, 'utf8');
    try {
      const config = JSON.parse(original);
      config.safety = { level: 2 };
      fs.writeFileSync(configPath, JSON.stringify(config));
      const quoted = ctx.run(writer, `git commit -m "note on ${HARD_RESET}"`);
      expect(quoted.status).toBe(0);
      expect(quoted.stdout).not.toContain('SELF-VERIFICATION');
      const real = ctx.run(writer, HARD_RESET);
      expect(real.status).toBe(0);
      expect(real.stdout).toContain('SELF-VERIFICATION');
      // The always-refused rules do not depend on the level.
      expect(ctx.run(writer, ROOT_DELETE).status).toBe(2);
      expect(ctx.run(writer, `${RM} /tmp/guard-scratch`).status).toBe(0);
    } finally { fs.writeFileSync(configPath, original); }
  });
  });

  describe('every refusal is recorded, and recording never changes a decision', () => {
  const logDir = () => path.join(ctx.dir, '.instar', 'logs');
  const logFile = () => path.join(logDir(), 'dangerous-command-refusals.jsonl');
  const reset = () => SafeFsExecutor.safeRmSync(logDir(), { recursive: true, force: true, operation: 'guard refusal log reset' });
  const rows = () => (fs.existsSync(logFile()) ? fs.readFileSync(logFile(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

  it(`${writer}: a refusal writes one line with time, session, rule and command; a pass writes none`, () => {
    reset();
    expect(ctx.run(writer, 'echo ok').status).toBe(0);
    expect(rows()).toHaveLength(0);
    expect(ctx.run(writer, ROOT_DELETE, { INSTAR_SESSION_NAME: 'fixture-session' }).status).toBe(2);
    expect(ctx.run(writer, HARD_RESET, { INSTAR_SESSION_NAME: 'fixture-session' }).status).toBe(2);
    const got = rows();
    expect(got).toHaveLength(2);
    for (const row of got) {
      expect(Object.keys(row).sort()).toEqual(['at', 'command', 'rule', 'session']);
      expect(row.session).toBe('fixture-session');
      expect(row.at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    }
    expect(got[0].command).toBe(ROOT_DELETE);
    expect(got[1].command).toBe(HARD_RESET);
    expect(got[1].rule).toContain('reset');
  });

  it(`${writer}: a removal that an older rule stopped leaves one line in its own record, without the command`, () => {
    reset();
    const command = `${RM} /private/tmp/guard-scratch/record-check; bash later.sh`;
    expect(ctx.run(writer, `ssh build-host '${command}'`, { INSTAR_SESSION_NAME: 'fixture-session' }).status).toBe(0);
    expect(rows()).toHaveLength(0);
    const text = fs.readFileSync(path.join(logDir(), 'dangerous-command-passes.jsonl'), 'utf8');
    expect(text.trim().split('\n')).toHaveLength(1);
    expect(JSON.parse(text)).toMatchObject({ session: 'fixture-session', rule: 'rm: a plain name or a quote' });
    expect(text).not.toMatch(/record-check|build-host|later/);
  });

  it(`${writer}: a credential in a refused command is never written`, () => {
    reset();
    const token = ['ghp', 'A'.repeat(36)].join('_');
    expect(ctx.run(writer, `echo ${token} && ${ROOT_DELETE}`).status).toBe(2);
    const text = fs.readFileSync(logFile(), 'utf8');
    expect(text).not.toContain(token);
    expect(text).toContain('[REDACTED]');
  });

  it(`${writer}: a log that cannot be written still refuses`, () => {
    reset();
    fs.mkdirSync(path.join(ctx.dir, '.instar'), { recursive: true });
    fs.writeFileSync(logDir(), 'not a folder'); // the logs folder cannot be created
    try {
      const result = ctx.run(writer, ROOT_DELETE);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('BLOCKED');
    } finally {
      SafeFsExecutor.safeRmSync(logDir(), { force: true, operation: 'guard refusal log reset' });
    }
  });
  });

  describe('text handed to something that runs it keeps the old match; targets and the log are tightened', () => {
  const NL = '\n';
  const MK = ['mk', 'fs.ext4'].join('');
  const DD = ['dd', 'if=image.iso'].join(' ');
  const HERE_DELETE = `${RM} .`;
  const STILL_REFUSED: string[] = [
    `echo "${ROOT_DELETE}" |${NL}  sh`, // 1: a pipe, then a line break
    `cat <<'RUN' |${NL}${HOME_DELETE}${NL}RUN${NL}bash`,
    `( echo "${ROOT_DELETE}" ) | sh`, // 2: a group piped into a shell
    `{ echo "cd /x"; echo "${HOME_DELETE}"; } | bash`,
    `echo "${HARD_RESET}" | while read c; do eval "$c"; done`,
    `bash -c "$(cat <<'RUN'${NL}${ROOT_DELETE}${NL}RUN${NL})"`, // 3: a substitution handed to a shell
    `eval "$(echo '${HOME_DELETE}')"`,
    `ssh build-host "$(printf '%s' '${HARD_RESET}')"`,
    `CMD='${ROOT_DELETE}'; eval "$CMD"`, // 4: a command kept in a variable or alias
    `CMD='${ROOT_DELETE}'; $CMD`,
    `alias tidy='${ROOT_DELETE}'`,
    `X='${MK} /dev/sdb1'; sudo $X`,
    `printf '${HOME_DELETE}\\n' | sh`, // 5: printf escapes glued onto the target
    `printf '${HERE_DELETE}\\n' | bash`,
    `echo "${ROOT_DELETE}" | $SHELL`, // 6: readers missing from the lists
    `npx tsx <<'TS'${NL}execSync("${HARD_RESET}")${NL}TS`,
    `${RM} ~root`, `${RM} ~/**`, `${RM} /Volumes/External`, `${RM} .instar`, `${RM} .claude`, // 7: targets
    `${DD} > /dev/disk4`, `${DD} | sudo tee /dev/rdisk3`, `${DD.replace('if=image.iso', 'if=/dev/zero')} of=//dev/sda`, // 8: dd onto a device
  ];
  const STILL_ALLOWED: string[] = [
    `git commit -m "$(cat <<'MSG'${NL}fix: the guard refused ${ROOT_DELETE}${NL}MSG${NL})"`,
    `cat > note.md <<'EOF'${NL}Never type ${ROOT_DELETE}${NL}EOF`,
    `${RM} /tmp/scratch-xyz`,
  ];
  it(`${writer}: every form from the read is refused`, () => {
    for (const command of STILL_REFUSED) expect([command, ctx.run(writer, command).status]).toEqual([command, 2]);
  });
  it(`${writer}: commands that never re-run text still pass`, () => {
    for (const command of STILL_ALLOWED) expect([command, ctx.run(writer, command).status]).toEqual([command, 0]);
  });
  it(`${writer}: the log redacts connection strings, JSON, flags and quoted values, and is private`, () => {
    const logDir = path.join(ctx.dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
    const secrets: Array<[string, string]> = [
      [`DATABASE_URL=postgres://user:Sup3rPass@host/db npx ${MIGRATE_RESET}`, 'Sup3rPass'],
      [`curl -d '{"password":"Js0nPass"}' x; npx ${MIGRATE_RESET}`, 'Js0nPass'],
      [`tool --password FlagPass1 && npx ${MIGRATE_RESET}`, 'FlagPass1'],
      [`password="two words here" npx ${MIGRATE_RESET}`, 'two words here'],
    ];
    for (const [command] of secrets) expect(ctx.run(writer, command).status).toBe(2);
    const text = fs.readFileSync(logFile, 'utf8');
    for (const [, secret] of secrets) expect(text).not.toContain(secret);
    expect(fs.statSync(logFile).mode & 0o777).toBe(0o600);
  });
  });
}

/** The checks that look across all three writers at once, or at shared source. Run once. */
export function registerSharedChecks(ctx: GuardFixture): void {
  it('uses the same word check in the risky loop of all three installed guards', () => {
    for (const writer of WRITERS) {
      const lines = fs.readFileSync(ctx.scripts[writer], 'utf8').split('\n');
      expect(lines.filter(line => line.includes('|| guard_needs_word_check'))).toEqual([
        '  if echo "$INPUT" | grep -qiE -e "$pattern" || guard_needs_word_check "$pattern"; then',
      ]);
    }
  });
describe('the anchor check can sit in a template literal', () => {
  it('holds no backtick and no dollar-brace pair', () => {
    expect(DANGEROUS_COMMAND_ANCHOR_CHECK).not.toContain(String.fromCharCode(96));
    expect(DANGEROUS_COMMAND_ANCHOR_CHECK).not.toContain(['$', '{'].join(''));
  });

  it('is interpolated once by each inline writer, ahead of the always-refused rules', () => {
    const root = path.resolve(import.meta.dirname, '../..');
    for (const file of ['src/commands/init.ts', 'src/core/PostUpdateMigrator.ts']) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      const marker = ['$', '{DANGEROUS_COMMAND_ANCHOR_CHECK}'].join('');
      expect(source.split(marker)).toHaveLength(2);
      expect(source.indexOf(marker)).toBeLessThan(source.indexOf('BLOCKED: Catastrophic command detected', source.indexOf(marker)));
    }
  });
});

  describe('every refusal is recorded, and recording never changes a decision', () => {
  it('the shared check carries the log function, and every writer calls it before each refusal', () => {
    expect(DANGEROUS_COMMAND_ANCHOR_CHECK).toContain('guard_log_refusal() {');
    for (const writer of ['init', 'updated', 'template']) {
      const source = fs.readFileSync(ctx.scripts[writer], 'utf8');
      const refusals = source.split('\n').filter((l) => /^\s*echo .BLOCKED: (Catastrophic|Potentially destructive|this command carries a literal credential|\$GUARD_HOST_HIT)/.test(l)).length;
      const calls = source.split('\n').filter((l) => /^\s*guard_log_refusal "(?!merge:)/.test(l)).length;
      expect(calls).toBe(refusals);
    }
  });
  });

  describe('text handed to something that runs it keeps the old match; targets and the log are tightened', () => {
  it('an existing log made with a wider mode is narrowed to 0600 before the append', () => {
    const logDir = path.join(ctx.dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(logFile, '');
    fs.chmodSync(logFile, 0o644);
    expect(ctx.run('template', ROOT_DELETE).status).toBe(2);
    expect(fs.statSync(logFile).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean)).toHaveLength(1);
  });
  it('a FIFO with no reader at the log path never delays the refusal', () => {
    const logDir = path.join(ctx.dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    for (const writer of ['init', 'updated', 'template']) {
      SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
      fs.mkdirSync(logDir, { recursive: true });
      expect(spawnSync('mkfifo', [logFile]).status).toBe(0);
      const started = Date.now();
      const result = spawnSync('bash', [ctx.scripts[writer], ROOT_DELETE], {
        cwd: ctx.dir, encoding: 'utf8', timeout: FIFO_HANG_KILL_MS,
        env: { ...process.env, RIPGREP_CONFIG_PATH: '', BASH_ENV: '', ENV: '', HOME: HOME_DIR, CLAUDE_PROJECT_DIR: ctx.dir },
      });
      expect([writer, result.status]).toEqual([writer, 2]); // a hang would be killed and give null
      // The guard's log open never waits (O_NONBLOCK), so the only limit is the hang kill above; a refusal that
      // returns before it did not hang. A hand-picked bound below the kill only measured the machine's load.
      expect(Date.now() - started).toBeLessThan(FIFO_HANG_KILL_MS);
      expect(fs.statSync(logFile).isFIFO()).toBe(true);
    }
    SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
  });
  it('the command reaches Python on stdin, never as an argument a process listing would show', () => {
    for (const body of [DANGEROUS_COMMAND_ANCHOR_CHECK]) {
      expect(body).not.toMatch(/python3 [^\n]*"\$INPUT"/);
      expect(body).toContain(`printf '%s' "$INPUT" | python3 -c "$GUARD_LOG_PY"`);
      expect(body).toContain(`printf '%s' "$INPUT" | python3 -c "$GUARD_ANCHOR_PY"`);
    }
  });
  it('a log over 5 MB takes no new line, and the refusal still happens', () => {
    const logDir = path.join(ctx.dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(logFile, 'x'.repeat(5 * 1024 * 1024 + 10));
    const before = fs.statSync(logFile).size;
    expect(ctx.run('template', ROOT_DELETE).status).toBe(2);
    expect(fs.statSync(logFile).size).toBe(before);
    SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
  });
  });
}
