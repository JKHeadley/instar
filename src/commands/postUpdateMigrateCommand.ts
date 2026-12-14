/**
 * The plain post-update `instar migrate` that an updater runs as a subprocess.
 *
 * CMT-3964. A legacy updater (published stable 1.3.2215, `dist/core/UpdateChecker.js:325-400`)
 * runs the CANDIDATE's `dist/cli.js migrate --dir <project>` (or `migrate` with no `--dir` on its
 * retry) with a 30 s timeout. On a non-zero exit, the timeout, a spawn error or unparseable
 * output it runs the OLD in-memory PostUpdateMigrator. For agents with codex-cli enabled, that
 * migrator rewrites `.codex/hooks.json` and drops user commands that share a group with an Instar
 * command.
 *
 * So the plain updater forms get an answer that cannot fail:
 *   - `dist/cli.js` is a tiny entry (`src/cliEntry.ts`) that imports only THIS module. It has no
 *     imports of its own. The entry answers the exact plain forms here, before the full CLI
 *     (`dist/cli-full.js`) and its dependencies load. A broken or slow dependency elsewhere in
 *     the package cannot reach these forms.
 *   - It does no migration and writes no file. It prints one small JSON line that reports the
 *     deferral, sets exit code 0 and returns, so the output is flushed.
 *
 * Where the deferred work runs: the installed version's server start (`commands/server.ts`, "Run
 * post-update migration on startup") runs the full migration when the installed version differs
 * from `state/last-migrated-version.json`. After an update the version has changed, so it runs
 * there. This module never writes that marker. If the version did NOT change (someone runs
 * `instar migrate` by hand on the same version), startup will not run it. That caller runs
 * `instar migrate --now --dir <same dir>`, which goes to the full CLI and runs the migration in
 * place. The message below says so.
 *
 * Residual, not fixable here: if the old process's Node binary is gone and no `node` is on PATH,
 * the legacy updater's spawn fails before this code runs.
 *
 * THIS FILE MUST STAY FREE OF IMPORTS: it is loaded before anything else in the package.
 */

/**
 * The line an updater shows under its migration warnings. It stays in `errors` on purpose: the
 * old 1.3.2215 updater shows only `upgraded` and `errors`, so this is the one place its operator
 * sees the deferral (Identity 4099e81f). The operator sentences say when setup runs without promising
 * it succeeded (Identity ae708fad); the command is marked as for agents (Chief bf87a92f).
 */
export const MIGRATE_DEFERRED_MESSAGE =
  "Setup will run when the new version starts. After an update, you don't need to do anything. " +
  '(For agents: if the version did not change, run `instar migrate --now --dir <same dir>`.)';

export interface DeferredMigrateOutput {
  upgraded: string[];
  skipped: string[];
  errors: string[];
  deferred: true;
  upgradeGuide: null;
}

/** The JSON a subprocess caller reads. `upgraded` and `errors` are what legacy updaters parse. */
export function deferredMigrateOutput(): DeferredMigrateOutput {
  return { upgraded: [], skipped: [], errors: [MIGRATE_DEFERRED_MESSAGE], deferred: true, upgradeGuide: null };
}

/**
 * True only for the exact plain updater forms:
 *   migrate | migrate --dir <d> | migrate -d <d> | migrate --dir=<d>
 * where <d> is non-empty and does not start with '-'. Anything else (`--now`, `--help`, a
 * subcommand, extra or invalid arguments) goes to the full CLI.
 */
export function isPlainUpdaterMigrate(args: readonly string[]): boolean {
  if (args[0] !== 'migrate') return false;
  if (args.length === 1) return true;
  const dirOk = (d: string | undefined) => typeof d === 'string' && d.length > 0 && !d.startsWith('-');
  if (args.length === 2) return args[1].startsWith('--dir=') && dirOk(args[1].slice('--dir='.length));
  if (args.length === 3) return (args[1] === '--dir' || args[1] === '-d') && dirOk(args[2]);
  return false;
}

/**
 * If `args` is a plain updater form, write the deferral, set exit code 0 (no process.exit, so the
 * write flushes) and return true. Otherwise return false and write nothing.
 */
export function deferPlainUpdaterMigrate(
  args: readonly string[],
  write: (chunk: string) => unknown = (chunk) => process.stdout.write(chunk),
): boolean {
  if (!isPlainUpdaterMigrate(args)) return false;
  write(JSON.stringify(deferredMigrateOutput()) + '\n');
  process.exitCode = 0;
  return true;
}
