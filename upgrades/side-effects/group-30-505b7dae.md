# Side-Effects Review — Group 30 composition (four changes on 505b7dae: car N landed-fix records, item 12, the orchestrator test types, CMT-3964)

**Version / slug:** `group-30-505b7dae`

**Change class:** correction — corrects: observed: Group 30 publishes four separately reviewed changes on main 505b7dae (Group 29's car N plus pair 4's three, one group instead of two runs, Chief 13:24:22), and the publisher needs one group record and one trace that covers every changed src, test and script file — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| A failure-log record for every landed fix, and a CI refusal record closes itself after a later passing run (Gap Fixes car N, re-cut on main; was Group 29, #4680) | landed-fix-records.md | One Decision Card (non-author), CONCUR 48a34462; re-cut checked c13cab81 |
| The local verify orchestrator test type-checks cleanly: three type corrections in one test file, no assertion change | orchestrator-test-types.md | One Decision Card (non-author), CONCUR 13 Dec 11:28 PT |
| The local verify failure diagnostics test covers a failed process whose reporter never writes a file, so unknown is told apart from a real zero (#3739 item 12) | local-verify-missing-reporter-test.md | One Decision Card (non-author), CONCUR 13 Dec 12:24 PT |
| A legacy updater's plain `migrate` call is answered by a tiny import-free `dist/cli.js` entry and never reaches its hook-rewriting fallback; `migrate --now` runs the migration in place (CMT-3964) | cmt-3964-migrate-defers.md | Identity and Security Levels: CONCUR aa01403a on diff ace07746 (r3), after holds 4099e81f and e394bc07; One Decision Card CONCUR 32eafeb3 |

## Decision points
- **No shared file between members:** car N touches src/core/types.ts, src/monitoring/CiFailurePoller.ts, FailureLedger.ts, LandedFixRecorder.ts, src/server/AgentServer.ts, four tests and an awareness file; the two test-only members touch three test files; CMT-3964 touches package.json, scripts/install-cli-entry.mjs, src/cli.ts, src/cliEntry.ts, src/commands/postUpdateMigrateCommand.ts, src/commands/slack-cli.ts and its own two tests.
- **It changes the build (CMT-3964):** `npm run build` now runs `scripts/install-cli-entry.mjs` right after tsc. That step moves tsc's `dist/cli.*` to `dist/cli-full.*` and writes the small entry at `dist/cli.js`. The `bin` path is unchanged.
- **Screened as composed:** the union screen on this exact tree ran after a fresh `npm run build`, with `INSTAR_REQUIRE_BUILT_CLI=1` so that `tests/e2e/migrate-defers-child-process.test.ts` counts (a skipped file is not a pass). The screen number is named in the commit message.
- **Replaces Group 29's group record:** #4680 is carried here; its group-29 record, trace and decision record are left out of this tree, so this is the one group record. #4680 stays open and is closed as carried when this lands.
- **#4680's two failed runs:** each failed one file that car N does not touch (job-launch-lifecycle teardown on the Studio, a known race since 6 Dec with fix 1909810f; job-portable-bundle restore on the M5, failed before on 5 Dec); both are on Small Failures' flaky list.
- **No docs/audits path.**

## Self-action
unbounded-self-action: n/a, for all four. Car N, landed-fix-records: a scan on the same six-hour cadence as the existing revert detector, read-only git, that writes failure-log records and closes only its own CI refusal records after a later passing run; nothing it writes triggers it again, and no gate reads its records. The two test members start, retry or signal nothing. CMT-3964 starts no action: the plain updater form now does less (one write and return), and the full migration still runs at the installed version's server start, as before.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
Per install, as CMT-3964's record states; car N runs where the failure ledger runs, as its record states; the test members none.

## Install note (Safe Build Updates owns it)
The next booked install of a build that carries this group is the first one where `dist/cli.js` is the entry. On that install's first stage, Safe Build Updates checks:
- the console's `--version` probe through the entry;
- the vh3 fingerprint;
- that the packed `cli.js`, `cli-full.js` and `commands/postUpdateMigrateCommand.js` are present together.
Machine Stewardship is told.

## Rollback cost
Revert the commit; the next build puts the full CLI back at dist/cli.js.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: 2026-12-13, group-28 and group-29 records, the same shape
Differs: the first group today carrying a build-step change.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 13:26 PT: CONCUR on the group composition: four members sharing no file: the CMT-3964 migrate deferral (cli entry, deferral module, the install-cli-entry build step), car N landed-fix records (LandedFixRecorder, CiFailurePoller, FailureLedger, wiring and awareness note), item 12 (missing-reporter fixture + integration test) and the orchestrator test types car; the union on main 505b7dae adds exactly their paths; screened GREEN on the exact union 9cd35d9f after a full build in screen 997, tsc-997 rc 0.
