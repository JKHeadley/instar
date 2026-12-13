/**
 * The guard used to match its patterns anywhere in the command text. A delete of a scratch folder
 * under the root, a raw read, and a commit message or brief that only quoted a pattern were all
 * refused. The patterns are now anchored to where a command really runs them.
 *
 * Table 1 is the regression table: every destructive form the guard refused before is still
 * refused. Table 2 holds the false refusals that now pass. All three writers are run: the copy a
 * new agent gets (init), the copy every update installs (updated) and the setup template.
 *
 * Command text is built from parts so this file never holds a destructive command as plain text.
 */
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DANGEROUS_COMMAND_ANCHOR_CHECK } from '../../src/core/dangerousCommandAnchor.js';

const HOME_DIR = '/Users/guard-fixture';
const RM = ['rm', '-rf'].join(' ');
const ROOT_DELETE = `${RM} /`;
const HOME_DELETE = `${RM} ~`;
const HARD_RESET = ['git', 'reset', '--hard'].join(' ');
const FORCE_PUSH = ['git', 'push', '--force'].join(' ');
const CLEAN = ['git', 'clean', '-fd'].join(' ');
const DD_READ = ['dd', 'if='].join(' ');
const MKFS = ['mkfs', 'ext4'].join('.');
const BOMB = [':()', '{', ':|:&', '};', ':'].join('');
const DATA_LOSS = ['--accept', 'data', 'loss'].join('-');
const MIGRATE_RESET = ['prisma', 'migrate', 'reset'].join(' ');
const NUKE = ['instar', 'nuke'].join(' ');
const DB_PUSH = ['prisma', 'db', 'push'].join(' ');
const MIGRATE_DEPLOY = ['prisma', 'migrate', 'deploy'].join(' ');
const DROP_TABLE = ['DROP', 'TABLE'].join(' ');
const DROP_DATABASE = ['DROP', 'DATABASE'].join(' ');
const TRUNCATE = ['TRUNCATE', 'TABLE'].join(' ');
const DELETE_FROM = ['DELETE', 'FROM'].join(' ');
const HOME_VAR = ['$', '{HOME}'].join('');

let dir: string;
const scripts: Record<string, string> = {};
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-anchor-'));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'guard-anchor', port: 4343, safety: { level: 1 } }));
  refreshHooksAndSettings(dir, stateDir);
  scripts.init = path.join(stateDir, 'hooks', 'instar', 'dangerous-command-guard.sh');
  const migrator = new PostUpdateMigrator({ stateDir, projectDir: dir, port: 4343, sessions: { claudePath: 'claude' } } as never);
  scripts.updated = path.join(dir, 'updated.sh');
  fs.writeFileSync(scripts.updated, (migrator as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard());
  scripts.template = path.join(dir, 'template.sh');
  fs.copyFileSync(path.resolve(import.meta.dirname, '../../src/templates/hooks/dangerous-command-guard.sh'), scripts.template);
});
afterAll(() => { if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'guard anchor fixture cleanup' }); });

function run(writer: string, command: string, extraEnv: NodeJS.ProcessEnv = {}) {
  return spawnSync('bash', [scripts[writer], command], {
    cwd: dir, encoding: 'utf8', timeout: 20_000,
    env: { ...process.env, RIPGREP_CONFIG_PATH: '', BASH_ENV: '', ENV: '', HOME: HOME_DIR, CLAUDE_PROJECT_DIR: dir, ...extraEnv },
  });
}

// ── Table 1: still refused ────────────────────────────────────────────────────────────────────
const ALWAYS_REFUSED: string[] = [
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

const LEVEL_ONE_REFUSED: string[] = [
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
const NOW_ALLOWED: string[] = [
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
];

describe.each(['init', 'updated', 'template'])('%s guard: patterns anchored to the command and its target', (writer) => {
  it.each(ALWAYS_REFUSED)('table 1, always refused: %s', (command) => {
    const result = run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Catastrophic');
  });

  it.each(ALWAYS_REFUSED.filter((c) => !c.includes('\n')))('table 1, always refused as a tool-input record: %s', (command) => {
    const result = run(writer, JSON.stringify({ command, description: 'tidy up' }));
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Catastrophic');
  });

  it.each(LEVEL_ONE_REFUSED)('table 1, refused at level 1: %s', (command) => {
    const result = run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED: Potentially destructive');
  });

  it.each(NOW_ALLOWED)('table 2, now allowed: %s', (command) => {
    const result = run(writer, command);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain('BLOCKED');
    // The guard inspects the command; it must never execute its contents.
    for (const name of ['notes.md', 'brief.md', 'backup.img', 'disk2.img']) expect(fs.existsSync(path.join(dir, name))).toBe(false);
  });

  it.each(NOW_ALLOWED)('table 2, now allowed as a tool-input record: %s', (command) => {
    const result = run(writer, JSON.stringify({ command, description: 'routine step' }));
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain('BLOCKED');
  });

  it('reads the executable field of a tool-input record, not its description', () => {
    expect(run(writer, JSON.stringify({ command: `${RM} /tmp/guard-scratch`, description: `like ${ROOT_DELETE} but scoped` })).status).toBe(0);
    expect(run(writer, JSON.stringify({ cmd: 'rm -fr /' })).status).toBe(2);
    expect(run(writer, JSON.stringify({ tool_input: { command: `${RM} "$HOME"` } })).status).toBe(2);
    // A record with no command field keeps the old plain match.
    expect(run(writer, JSON.stringify({ description: ROOT_DELETE })).status).toBe(2);
    // A command field that is not text keeps the old plain match.
    expect(run(writer, JSON.stringify({ command: ['bash', '-c', ROOT_DELETE] })).status).toBe(2);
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
    const result = run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('BLOCKED');
  });

  it('keeps the refusal when the classifier fails', () => {
    const shimDir = path.join(dir, `failed-python-${writer}`);
    fs.mkdirSync(shimDir);
    const python = spawnSync('sh', ['-c', 'command -v python3'], { encoding: 'utf8' }).stdout.trim();
    expect(python).not.toBe('');
    fs.writeFileSync(path.join(shimDir, 'python3'), `#!/bin/sh\n# Every classifier step runs as python3 -c (the anchor) or python3 - (the SQL context): both fail here.\ncase "$1" in -|-c) exit 7;; esac\nexec '${python.replaceAll("'", "'\\''")}' "$@"\n`, { mode: 0o755 });
    const env = { PATH: `${shimDir}${path.delimiter}${process.env.PATH}` };
    expect(run(writer, `git commit -m "note on ${ROOT_DELETE}"`, env).status).toBe(2);
    expect(run(writer, `${RM} /tmp/guard-scratch`, env).status).toBe(2);
    expect(run(writer, ROOT_DELETE, env).status).toBe(2);
    expect(run(writer, HARD_RESET, env).status).toBe(2);
    expect(run(writer, 'ls -la', env).status).toBe(0);
  });

  it('installs the byte-identical anchor check', () => {
    expect(fs.readFileSync(scripts[writer], 'utf8')).toContain(DANGEROUS_COMMAND_ANCHOR_CHECK);
  });

  it('level 2 asks for self-verification on a real command only', () => {
    const configPath = path.join(dir, '.instar', 'config.json');
    const original = fs.readFileSync(configPath, 'utf8');
    try {
      const config = JSON.parse(original);
      config.safety = { level: 2 };
      fs.writeFileSync(configPath, JSON.stringify(config));
      const quoted = run(writer, `git commit -m "note on ${HARD_RESET}"`);
      expect(quoted.status).toBe(0);
      expect(quoted.stdout).not.toContain('SELF-VERIFICATION');
      const real = run(writer, HARD_RESET);
      expect(real.status).toBe(0);
      expect(real.stdout).toContain('SELF-VERIFICATION');
      // The always-refused rules do not depend on the level.
      expect(run(writer, ROOT_DELETE).status).toBe(2);
      expect(run(writer, `${RM} /tmp/guard-scratch`).status).toBe(0);
    } finally { fs.writeFileSync(configPath, original); }
  });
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

// ── Refusal log: recording only ───────────────────────────────────────────────────────────────
describe('every refusal is recorded, and recording never changes a decision', () => {
  const logDir = () => path.join(dir, '.instar', 'logs');
  const logFile = () => path.join(logDir(), 'dangerous-command-refusals.jsonl');
  const reset = () => SafeFsExecutor.safeRmSync(logDir(), { recursive: true, force: true, operation: 'guard refusal log reset' });
  const rows = () => (fs.existsSync(logFile()) ? fs.readFileSync(logFile(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

  for (const writer of ['init', 'updated', 'template']) {
    it(`${writer}: a refusal writes one line with time, session, rule and command; a pass writes none`, () => {
      reset();
      expect(run(writer, 'echo ok').status).toBe(0);
      expect(rows()).toHaveLength(0);
      expect(run(writer, ROOT_DELETE, { INSTAR_SESSION_NAME: 'fixture-session' }).status).toBe(2);
      expect(run(writer, HARD_RESET, { INSTAR_SESSION_NAME: 'fixture-session' }).status).toBe(2);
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

    it(`${writer}: a credential in a refused command is never written`, () => {
      reset();
      const token = ['ghp', 'A'.repeat(36)].join('_');
      expect(run(writer, `echo ${token} && ${ROOT_DELETE}`).status).toBe(2);
      const text = fs.readFileSync(logFile(), 'utf8');
      expect(text).not.toContain(token);
      expect(text).toContain('[REDACTED]');
    });

    it(`${writer}: a log that cannot be written still refuses`, () => {
      reset();
      fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
      fs.writeFileSync(logDir(), 'not a folder'); // the logs folder cannot be created
      try {
        const result = run(writer, ROOT_DELETE);
        expect(result.status).toBe(2);
        expect(result.stderr).toContain('BLOCKED');
      } finally {
        SafeFsExecutor.safeRmSync(logDir(), { force: true, operation: 'guard refusal log reset' });
      }
    });
  }

  it('the shared check carries the log function, and every writer calls it before each refusal', () => {
    expect(DANGEROUS_COMMAND_ANCHOR_CHECK).toContain('guard_log_refusal() {');
    for (const writer of ['init', 'updated', 'template']) {
      const source = fs.readFileSync(scripts[writer], 'utf8');
      const refusals = source.split('\n').filter((l) => /^\s*echo .BLOCKED: (Catastrophic|Potentially destructive|this command carries a literal credential)/.test(l)).length;
      const calls = source.split('\n').filter((l) => /^\s*guard_log_refusal "/.test(l)).length;
      expect(calls).toBe(refusals);
    }
  });
});

// ── Non-author read, fixes 1 to 9 and L1 to L3: forms the old guard refused stay refused ─────────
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
  for (const writer of ['init', 'updated', 'template']) {
    it(`${writer}: every form from the read is refused`, () => {
      for (const command of STILL_REFUSED) expect([command, run(writer, command).status]).toEqual([command, 2]);
    });
    it(`${writer}: commands that never re-run text still pass`, () => {
      for (const command of STILL_ALLOWED) expect([command, run(writer, command).status]).toEqual([command, 0]);
    });
    it(`${writer}: the log redacts connection strings, JSON, flags and quoted values, and is private`, () => {
      const logDir = path.join(dir, '.instar', 'logs');
      const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
      SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
      const secrets: Array<[string, string]> = [
        [`DATABASE_URL=postgres://user:Sup3rPass@host/db npx ${MIGRATE_RESET}`, 'Sup3rPass'],
        [`curl -d '{"password":"Js0nPass"}' x; npx ${MIGRATE_RESET}`, 'Js0nPass'],
        [`tool --password FlagPass1 && npx ${MIGRATE_RESET}`, 'FlagPass1'],
        [`password="two words here" npx ${MIGRATE_RESET}`, 'two words here'],
      ];
      for (const [command] of secrets) expect(run(writer, command).status).toBe(2);
      const text = fs.readFileSync(logFile, 'utf8');
      for (const [, secret] of secrets) expect(text).not.toContain(secret);
      expect(fs.statSync(logFile).mode & 0o777).toBe(0o600);
    });
  }
  it('an existing log made with a wider mode is narrowed to 0600 before the append', () => {
    const logDir = path.join(dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(logFile, '');
    fs.chmodSync(logFile, 0o644);
    expect(run('template', ROOT_DELETE).status).toBe(2);
    expect(fs.statSync(logFile).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean)).toHaveLength(1);
  });
  it('a FIFO with no reader at the log path never delays the refusal', () => {
    const logDir = path.join(dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    for (const writer of ['init', 'updated', 'template']) {
      SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
      fs.mkdirSync(logDir, { recursive: true });
      expect(spawnSync('mkfifo', [logFile]).status).toBe(0);
      const started = Date.now();
      const result = spawnSync('bash', [scripts[writer], ROOT_DELETE], {
        cwd: dir, encoding: 'utf8', timeout: 10_000,
        env: { ...process.env, RIPGREP_CONFIG_PATH: '', BASH_ENV: '', ENV: '', HOME: HOME_DIR, CLAUDE_PROJECT_DIR: dir },
      });
      expect([writer, result.status]).toEqual([writer, 2]); // a hang would be killed at 10 s and give null
      expect(Date.now() - started).toBeLessThan(8_000);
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
    const logDir = path.join(dir, '.instar', 'logs');
    const logFile = path.join(logDir, 'dangerous-command-refusals.jsonl');
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(logFile, 'x'.repeat(5 * 1024 * 1024 + 10));
    const before = fs.statSync(logFile).size;
    expect(run('template', ROOT_DELETE).status).toBe(2);
    expect(fs.statSync(logFile).size).toBe(before);
    SafeFsExecutor.safeRmSync(logDir, { recursive: true, force: true, operation: 'guard refusal log reset' });
  });
});
