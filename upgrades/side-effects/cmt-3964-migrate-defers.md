# Side-Effects Review — A legacy updater's plain `migrate` call is answered by a tiny entry and never reaches its destructive fallback

**Version / slug:** `cmt-3964-migrate-defers`
**Date:** `2026-12-13`
**Author:** `Echo (Safe Build Updates)`
**Second-pass reviewer:** `Echo Identity and Security Levels (non-author), CONCUR aa01403a on diff ace07746 (r3), after holds 4099e81f (r1) and e394bc07 (r2)`

**Change class:** correction — corrects: observed: the published stable 1.3.2215 updater (`dist/core/UpdateChecker.js:325-400` in the npm tarball) runs the candidate's `dist/cli.js migrate --dir <project>` with a 30 s timeout and, on a non-zero exit, a timeout, a spawn error or a throw, runs its OLD in-memory PostUpdateMigrator, which for codex-cli agents rewrites `.codex/hooks.json` and drops user commands that share a group with an Instar command (`installCodexHooks.js:141-168` in that tarball); the current candidate's `migrate` exits 1 on any error (CMT-3964, the stable release hold) — surface: the package's `dist/cli.js` entry for the four plain `migrate` forms, and the full CLI's plain `migrate` action

## Summary of the change

1. `src/commands/postUpdateMigrateCommand.ts` (new, no imports): `isPlainUpdaterMigrate(args)` is true only for `migrate`, `migrate --dir <d>`, `migrate -d <d>` and `migrate --dir=<d>`, where `<d>` is non-empty and does not start with `-`. `deferPlainUpdaterMigrate` writes one JSON line `{upgraded:[],skipped:[],errors:[<deferral notice>],deferred:true,upgradeGuide:null}`, sets `process.exitCode = 0` and returns (no `process.exit`, so the line is flushed).
2. `src/cliEntry.ts` (new) becomes `dist/cli.js`. Its only import is that module. It answers the plain forms and otherwise runs `await import('./cli-full.js')`, the full CLI, unchanged.
3. `scripts/install-cli-entry.mjs` (new build step, in `npm run build` right after tsc) renames tsc's `dist/cli.{js,js.map,d.ts,d.ts.map}` to `dist/cli-full.*` and writes the entry to `dist/cli.js`. It is idempotent. `src/cli.ts` stays where it is, so every script and test that reads it is unchanged.
4. `src/cli.ts`: the top-level `migrate` gains `--now`. Without `--now` it prints the same deferral (this covers someone running `cli-full.js` directly). With `--now` it runs the previous body unchanged.
5. `src/commands/slack-cli.ts`: "Run instar migrate to retry" becomes "Run instar migrate --now to retry".

The deferred work: the installed version's server start (`src/commands/server.ts` 5816-5856) runs the full migration when the installed version differs from `state/last-migrated-version.json`. Neither the deferral nor the 1.3.2215 updater writes that marker. A same-version manual caller is told to run `--now` with the same `--dir`.

## Decision-point inventory

- `isPlainUpdaterMigrate`: a fixed, exact argument match. No judgment.
- The full CLI's `migrate` without `--now`: now defers instead of migrating.

## 1. Over-block

A person or script that ran plain `instar migrate` to migrate in place now gets a deferral. The notice names `--now`. In-repo callers were searched: the only spawner is `UpdateChecker.ts:630`, which already treats any outcome as "defer to startup". The one user-facing hint (slack-cli) now says `--now`.

## 2. Under-block

A legacy updater can still reach its fallback when the candidate cannot start at all: the Node binary is gone with no `node` on PATH, or the entry or its one module is missing from the package. The first is named as a residual. The second is covered by the release evidence, which checks the packed `cli.js`, `cli-full.js` and `commands/postUpdateMigrateCommand.js` together (Identity aa01403a: the signed-candidate file list checks only `cli.js` of the three).

## 3. Level-of-abstraction fit

The candidate's entry is the only side we control in a legacy update. Answering before the full CLI loads is what makes the answer independent of every other dependency.

## 4. Signal vs authority compliance

No new authority. The change removes work from a subprocess and leaves migration to the existing startup path.

## 4b. Judgment-point check

None. These are exact argument forms.

## 5. Interactions

- Current updater (`UpdateChecker.ts:630-667`): parses the JSON and shows the warning. It never ran its own migrator, so nothing changes there.
- Server start: unchanged. It still runs the migration on a version change and always processes upgrade guides.
- Every other CLI invocation (server, lifeline, `--version`, and the version probes in `validateCandidate`) goes through one extra dynamic import. A process's `argv[1]` is still `dist/cli.js`, so process matching is unchanged.

## 6. External surfaces

- The output of plain `instar migrate`.
- A new `--now` flag.
- One new file in the package, `dist/cli-full.js` (plus its map and declarations). The `bin` path is unchanged.

## 7. Multi-machine posture

Per install. Nothing shared.

## 8. Rollback cost

Revert the commit. The next build puts the full CLI back at `dist/cli.js`. No state or migration is involved.

## Self-action
unbounded-self-action: n/a. The change starts no action. The plain form now does less: one write and return.

## Seen before

Searched: "registration skipped during update", "in-memory PostUpdateMigrator", "defer to startup", "Intelligence download (fallback)" and `.codex/hooks.json` (upgrades/side-effects records and git history on the Mini lane worktree; the SBU open-loops log; pool conversation search; 2026-12-13).
Found: 2026-12-01, 6527bed30 "fix(update): preserve existing Codex project hook registrations": the current migrator skips project Codex registration during update. 2026-12-02, 5d741a71b "fix(update): defer failed candidate migrations without legacy fallback" (record update-defer-failed-candidate-migration.md): the current updater defers to startup when the candidate's migrate fails. 2026-12-12, Chief 717c76b0 / CMT-3964: the stable release was held because a stable 1.3.2215 updater still has its own fallback. 2026-12-13, release evidence (cmt-3964-car/evidence-20261213/RECEIPT.md): a baseline with a failing plain migrate made the published 1.3.2215 updater fall back and drop a user command sharing an Instar group in `.codex/hooks.json`.
Differs: both earlier fixes changed the CURRENT updater and migrator, which an agent only gets after updating; this change acts on the PACKAGE that an already-installed OLD 1.3.2215 updater spawns, so that updater's plain migrate succeeds with a deferral and never reaches its fallback.

## Conclusion

This closes the reachable paths from a legacy update to the destructive fallback, except the named no-runtime residual. Ship after screening. Stable release clearance stays with the separate legacy-update evidence.

## Evidence pointers

- `tests/unit/postUpdateMigrateCommand.test.ts` (22): the matcher table (4 plain forms true; 13 others false, including `--now` in either order, `--dir` with no value, `--dir=`, extra arguments and a subcommand); the output shape and size; flushed write with exit code 0; no imports in the module, and exactly one import in the entry.
- `tests/e2e/migrate-defers-child-process.test.ts` (9, built `dist/`; `INSTAR_REQUIRE_BUILT_CLI=1` turns a missing build into a failure, otherwise an explicit skip):
  - the 4 plain forms: no spawn error, no signal, status 0, one JSON line, and a byte-identical project tree, including a `.codex/hooks.json` with a user command in an Instar group;
  - `--now`: status 0, a parsed full result, `upgraded` non-empty, and `.instar/hooks/instar/*` written;
  - `--version` goes through the full CLI;
  - a disposable package with no full CLI, with a full CLI that throws on import, and with one that blocks forever: plain forms defer promptly, while `--now` and `--help` reach the failure or the block.
- The existing CLI e2e tests (cli-unknown-command, cli-fetch-http1-pinned, dev-preflight-cli, which includes the full lint) pass with the entry.
