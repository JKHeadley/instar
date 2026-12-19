# Side-Effects Review — the short run for changes that touch only tests and documents

**Version / slug:** `local-verify-short-run-tests-docs`
**Date:** `2026-12-18`
**Author:** `echo (Gap Fixes builder)`
**Second-pass reviewer:** `Small Failures (non-author)`

**Change class:** capability — ladder: not applicable: the Chief of Staff ruled on 18 Dec 2026 (51638f33) that the short run ships live with a switch to turn it off (monitoring.localVerify.shortRunTestsDocs, absent means on), after one non-author read, so there is no dark stage

## Summary of the change

1. `src/localVerify/shortRun.ts` (new) decides from the exact changed-file list whether a pull request qualifies. Every changed path must be a test file (`tests/**/*.test.ts`, never under `tests/setup/`, fixtures or helpers), a Markdown document under `docs/` or `upgrades/` or at the root, or the change's own trace or decision record. An unreadable list, an empty list, a harness-changing change (the existing harness classifier) or any other path refuses it, and the verify runs in full. A changed document that source code reads also refuses it (`doc-read-by-source`): its full path, its own folder quoted, or that folder as joined quoted parts appears in a file under `src/`, so a test can read it through source without naming it (Small Failures 8ce7c4e0: the stall-coverage validator walks `docs/frameworks`). An unreadable source file refuses too. At 5ac5911d, 458 of the 4,543 documents under `docs/` keep the short run (specs, frameworks and the folders source walks do not), so the gain is mostly for test-only changes.
2. A qualifying verify runs, per lane: the change's own test files, every test whose text names a changed path or imports a changed test file by its module specifier (`../integration/x.test.js`), and every test on `FOLDER_SCANNERS` (tests that walk a whole repository folder; 41 today). A lane left empty keeps one presence file (its fastest recorded file, else its first by path). If any test it must read cannot be read, the verify runs in full. `tests/unit/localVerify/shortRun-scanners-complete.test.ts` applies the scanner rule to every test file and fails when one is on neither list. `NOT_FOLDER_SCANNERS` gained `tests/unit/localVerify/releaseChainProof.test.ts` (added on main by #4775; it walks git commits inside a temporary repository).
3. The orchestrator narrows the lane inventory, names the files on the lane command (so a one-process lane never runs its whole configuration), and writes `shortRun: { files }` on the record. Main verifies, stacked reviews and borrowed-helper slices never take it; a peer receives no new field and runs in full.
4. `hasCompleteGreenGatingLanes` returns false for a short record, and the equal-tree checks decline it by name (`record-short-run`). A short pass therefore never stands in for a full run: equal-tree main credit, the red-hold lift, release-preview credit, stacked merges and parent evidence all ask for a full one. Main still runs its own full verify after the landing.
5. Switch: `monitoring.localVerify.shortRunTestsDocs`, read at each verify start. Absent or `on` means on; `off` or any other value means every PR runs in full. No default is written.

Tests: `shortRun.test.ts` (switch, qualification on 22 refused shapes, name matching, the scanner rule, selection and presence, unreadable), `shortRun-scanners-complete.test.ts`, `record.test.ts` (field validation, refused on main), `firstPartFlow.test.ts` (the real `runVerify` with fake seams: selection, named files, failure still fails, refusals run in full, switch off, stacked review, composition with first parts), `LocalVerifyService.test.ts` (a short record is not credited where the same record without it is), `firstPartService.test.ts` (a short record is no trial observation).

## Decision-point inventory

One new decision point: whether a PR verify runs a selection. It is `invariant`: a fixed path allowlist that fails closed to the full run. The merge decision itself is unchanged: a short pass merges like a pass, and a failed selected file fails the verify.

## 1. Over-block

None: a refusal means the full run, which is today's behaviour.

## 2. Under-block

A test that reads a changed document without naming it, without walking a listed folder, and without a source file naming the document or its folder (for example a source walk of a parent folder) is not run before merge. The full main run after landing still runs it. When main is red there, the existing main-red hold admits only repair and revert candidates; no automatic revert exists, stated plainly. The scanner-completeness test catches a new folder-walking test at once. Named residual (Small Failures 5331763d): source that walks a top folder recursively is matched only on the document's own folder, so a deep document such as upgrades/side-effects/x.md is not refused by a walk of 'upgrades' (UpgradeGuideProcessor.ts:234, whose tests are on FOLDER_SCANNERS). Matching ancestor folders would refuse every document. A red main after a deep-document change should be traced here first.

## 3. Level-of-abstraction fit

Inside the orchestrator's existing inventory step, beside first parts; the credit rule stays in the one existing function every credit path calls.

## 4. Signal vs authority compliance

No authority added: the selection only narrows what runs; every credit path keeps its rule and now refuses short records.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point: a fixed allowlist and fixed lists.

## 5. Interactions

First parts are chosen from the narrowed inventory, and a short record is no observation for the first-parts trial, whose comparison of run minutes needs whole runs (Scaling a7f9b02d). Main's own run-time reference counts main runs only, which never take the short run. Borrowed slices are skipped on a short run. The record field is checked on import (refused on main, exact shape). The policy hash changes with the verifier files, as with any verifier change.

## 6. External surfaces

One config key, unset by default. No route, migration or message.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each run machine reads its own switch. A peer is never asked for a short run, and a short record carries its field when signed, so no machine credits it as full. Verifier files change, so it needs the paired installation, the Studio first and then the peers.

## 8. Rollback cost

Set the switch to `off` (read at the next verify start), or revert and install the revert the paired way. Short records already written stay readable and are never credited as full.

Rollout condition (Chief 1575815b): this goes live only after the installed verifier stack carrying the main-confirmation fix (a failure that moves between main runs may otherwise never confirm red), so it lands after that stack. No automatic revert is built or ordered; the full main run plus the main-red hold protect main. After one live day: report how many changes qualified, the minutes saved, and whether any short-run landing was followed by a red main naming a file it did not run.

## Migration parity

None needed: no installed file, config default or hook changes.

## Unverified, stated plainly

The saving is estimated from the 30 days before 18 Dec 2026: test-and-document changes took about 9% of verify time (about 26 hours over 731 verifies). It is not yet measured on a real short run.

## Seen before

- **Searched:** the Local Verify records for runs that pick a subset of tests
- **Found:** 2026-11-18 (local-verify-focused-preflight), a five-file focused run before the full run, never switched on; 2026-11-19 (local-verify-likely-failing-first), likely-failing files run first inside the full run; 2026-12-04 (local-verify-rule-tests-first), rule tests run first
- **Differs:** those reorder or front-load a full run; this replaces the full PR run with a selection, only for changes made of tests and documents, and the full run of main after landing stays

## Second-pass review

**Reviewer:** Small Failures (non-author), 18 Dec 2026. HOLD on ee266d99 (8ce7c4e0: a document read through source code; a test importing a changed test file), both fixed in 82e7dd0f; CONCUR (5331763d) with one residual named under Under-block.
