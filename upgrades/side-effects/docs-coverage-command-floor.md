# Side-Effects Review — Two developer commands get their guide entries, so Docs Coverage passes on main

**Version / slug:** `docs-coverage-command-floor`

**Change class:** correction — corrects: observed: the Docs Coverage CI job fails on main 4d39a70b ("command 59% < 60%", 21 of 56 commands documented); `instar dev:open-pr` and `instar dev:profile-node` exist in src/cli.ts but no guide page names them, so every pull request shows a red Docs Coverage check it did not cause — surface: one contributor guide page

## What changes
- `site/src/content/docs/guides/contributor-checks.md`: two short sections, one for `instar dev:open-pr` and one for `instar dev:profile-node`, each saying what the command does and its one caution. No code changes.

## Decision-point inventory
- None. Text only.

## 1. Over-block
None.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
The contributor checks guide is where the other `dev:` commands (`dev:preflight`, `dev:ci-failures`) are documented.

## 4. Signal vs authority compliance
Text people and agents read; it decides nothing. The coverage floor itself is unchanged.

## 5. Interactions
`scripts/docs-coverage.mjs --check` counts the two commands as documented: command coverage goes from 21/56 (59%) to 23/56 (61%), above the 60% floor. No other category changes.

## 6. External surfaces
The public docs site gains two sections.

## 7. Multi-machine posture
Same on every machine; documentation only.

## 8. Rollback cost
Revert one file; Docs Coverage goes red again.

## Self-action
unbounded-self-action: n/a. Text only.

## Evidence
- Main 4d39a70b, `node scripts/docs-coverage.mjs --check`: "command 59% (21/56) floor 60%", "docs-coverage check failed". With this page: "command 61% (23/56) floor 60%", "docs-coverage check passed".
- CI on main: Docs Coverage failed on 860f441b and eca7a724 (14 Dec 2026).
- The text matches the code: src/commands/devOpenPr.ts (reading before the push, push, `Project:` line, link recorded; a link or reading failure never stops the push or the pull request) and src/commands/devProfileNode.ts (SIGUSR1 opens a localhost inspector that stays open until the process restarts).

## Seen before

Searched: docs coverage | command floor (git log of scripts/docs-coverage.mjs and records on main, 2026-12-14)
Found: 2026-11-06, 98d8f92b "document `instar mobile introducer` (fixes Docs Coverage on main)"
Differs: a different command fell under the floor then; the cure is the same, a guide entry for each new command.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 14 Dec 2026 03:17 PT: CONCUR on d36f51c4: the guide matches both CLI declarations, the project link behaviour and the inspector warning; the correction line names the observed failure and surface; the coverage score includes partial credit.
