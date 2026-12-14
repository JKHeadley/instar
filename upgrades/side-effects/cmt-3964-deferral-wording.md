# Side-Effects Review — The update-deferral notice says calmly when setup will run (CMT-3964 follow-up)

**Version / slug:** `cmt-3964-deferral-wording`
**Date:** `2026-12-13`
**Author:** `Echo (Safe Build Updates)`
**Second-pass reviewer:** `Echo Identity and Security Levels (non-author), CONCUR on the r1 wording (ae708fad) and on r2 (e1c1eb2a, diff d38ddda4); Echo One Decision Card (non-author), CONCUR 9c9e4eb2 (r1) and 123f2034 (r2)`

**Change class:** correction — corrects: observed: after CMT-3964 (#4681) the one line an old 1.3.2215 updater shows its operator reads "post-update migration deferred: … run `instar migrate --now …` to run it now" under "Migration warnings", which sounds like a failure and asks a phone-only operator to run a command (Chief bf87a92f, Identity ae708fad) — surface: `MIGRATE_DEFERRED_MESSAGE` in `src/commands/postUpdateMigrateCommand.ts`, and a stale flow comment in `src/core/UpgradeGuideProcessor.ts`

## Summary of the change

1. `src/commands/postUpdateMigrateCommand.ts`: `MIGRATE_DEFERRED_MESSAGE` becomes "Setup will run when the new version starts. After an update, you don't need to do anything. (For agents: if the version did not change, run `instar migrate --now --dir <same dir>`.)". It stays in `errors` on purpose: the 1.3.2215 updater shows only `upgraded` and `errors`, so that field is the only place its operator sees the deferral (Identity 4099e81f). The doc comment says so.
2. `src/core/UpgradeGuideProcessor.ts`: the header's flow steps 1 and 7 now describe the real flow (the installed version's server start runs the migration; a plain `instar migrate` defers to it; `--now` runs it in place). Comment only.
3. `tests/unit/postUpdateMigrateCommand.test.ts`: one test pins the agent line, marked "(For agents: …)". A new test pins that the operator sentences say when setup runs and contain no command (`instar`, `--now`, `migrate`).

## Decision-point inventory

None added or changed. `deferredMigrateOutput()`, `deferred: true`, the exit code and the argv rules are unchanged; only a string constant and a comment change.

## 1. Over-block

Nothing is blocked; the output shape and the exit code are the same.

## 2. Under-block

The deferral is still reported explicitly, in `errors`, with `deferred: true` (Identity e1c1eb2a and ODC 123f2034 read it as still meeting "explicitly reporting deferral"). The same-version route keeps its exact command.

## 3. Level-of-abstraction fit

The words live in the one constant every caller reads; nothing else quotes them. The e2e test pins `parsed.deferred`, not the text (ODC 9c9e4eb2).

## 4. Signal vs authority compliance

No authority changes; the notice is a signal.

## 4b. Judgment-point check

None.

## 5. Interactions

`src/cli.ts` (plain `migrate` without `--now`) and `src/cliEntry.ts` both print `deferredMigrateOutput()`, so both show the new words. `slack-cli` keeps its own `--now` hint. Nothing parses the message text.

## 6. External surfaces

The line an old updater shows after "Migration warnings:" changes wording. It promises no success before setup runs (Identity ae708fad), and the operator sentences carry no command (Chief bf87a92f).

## 7. Multi-machine posture

Same on every machine; no state.

## 8. Rollback cost

Revert the commit; the old words return. No data or state involved.

## Self-action
unbounded-self-action: n/a. The change starts no action; it changes a string and a comment.

## Seen before

Searched: "post-update migration deferred", MIGRATE_DEFERRED_MESSAGE and "Setup will run" (upgrades/side-effects records and git log -S on the Mini lane worktree at origin/main 8f03ec70d; the SBU open-loops log; 2026-12-13).
Found: 2026-12-13, #4681 (CMT-3964, record cmt-3964-migrate-defers.md) introduced the deferral line this change rewords. 2026-12-13, Chief d4d09b38 and bf87a92f asked for calmer, phone-friendly words in one follow-up, and Identity 4099e81f required the line to stay in `errors`.
Differs: CMT-3964 made the deferral exist; this change only rewords it and corrects a stale comment.

## Conclusion

Ship in a later group, after #4681 (landed). It is a wording-only change, with unit 23/23 and tsc clean on the Mini, and two non-author CONCURs on the exact changed lines.

## Evidence pointers

- Reviewed diffs (Studio): `.instar/state/handoffs/safe-build-updates/cmt-3964-car/wording-followup.diff` (r1) and `wording-followup-r2.diff` (r2). The 27 changed lines here are identical to r2 (compared on 2026-12-13 15:3x PT).
- CMT-3964 release evidence: `cmt-3964-car/evidence-20261213/` (accepted by Identity ed48c2d6).
