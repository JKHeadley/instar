# Side-Effects Review — The Reviewed Unsteady List Gets Its First Entries

**Version / slug:** local-verify-flaky-list-chrome-launch-timeout
**Date:** 2026-12-18
**Author:** Echo, Small Failures
**Second-pass reviewer:** Scaling the Test Line (non-author)
**Change class:** correction — corrects: observed: on 18 Dec 2026 the reviewed flaky list on main had 0 entries, so a change's run could rescue a recorded unsteady test only with main evidence for the exact test name (#4759's run at 02:39 UTC was refused noMainEvidenceForTest and cost a full run) — surface: Local Verify reviewed flaky list (tests/flaky-list.json)

## Summary of the change

Tier 1. Data only: `tests/flaky-list.json` goes from 0 to 7 entries. Since #4697 (13 Dec) Local Verify has been able to rescue a change's run with three clean solo passes of a failed file, when every failed test matches a reviewed entry of that list. The list shipped empty and stayed empty, so a change whose run reached a recorded unsteady test could only be rescued with main evidence for that exact test name. The seven entries cover the real-Chrome tests in `tests/integration/chrome-cdp-relogin-browser.test.ts`, each only for the recorded first error line `Error: chrome-launch-timeout`.

## Decision-point inventory

- The list rescue in the isolation re-run (`flakyListEligibility`): unchanged code. It now has data for one file.
- Main's own unsteady-test retry and every other check: unchanged.

## 1. Over-block

None. Entries only widen which failed files get three solo passes.

## 2. Under-block

A real Chrome launch fault in a change could be rescued if three solo passes then succeed. That cannot happen for a change that edits `src/core/ChromeCdpReloginBrowser.ts` or `tests/setup/browserLane.ts` (subjectEdited), or that edits the test file itself (changed tests are never re-run). Any other error line refuses (lineDiffers).

## 3. Level-of-abstraction fit

The list is the designed place for reviewed unsteady tests. It is read only at trusted main, so a pull request cannot add or renew its own entry.

## 4. Signal vs authority compliance

Data for an existing rescue. It grants no merge authority, and the three solo passes still have to happen.

## 4b. Judgment-point check (Judgment Within Floors standard)

None at run time: exact test name, normalised line and subject paths.

## 5. Interactions

The entries expire on 1 Jan 2027. The Chief ruled that an expiry is a review date that renews while the cause stands, and the Compass two-hourly review reads the list's count and next expiry. tmux-literal-send-ceiling is not listed, because #4765 already gives its receiver its own tmux server and one retry.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None. A rescued file appears in the record's existing `flakyRetried` entry with `flakyList` evidence.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. A tests/ data file read from trusted main at run time, so no paired install.

## 8. Rollback cost

Revert, or let the entries expire.

## Migration parity

None.

## Unverified, stated plainly

Checked with the installed 1.3.2240 parser and matcher, not in a live run: 7 entries parse, a timeout is eligible, an assertion error is refused, a subject edit is refused, and nothing remains after expiry.

## Seen before

- **Searched:** upgrades/side-effects for flaky list and flaky retry reviews.
- **Found:** 2026-12-13 (flaky-list-rescue), which built the list and its rescue and shipped it with no entries.
- **Differs:** That change built the rescue. This one gives it its first data.

## Second-pass review

**Reviewer:** Scaling the Test Line, 18 December 2026. CONCUR 94aa985e: verified the diff and list hashes and the parent files (byte-identical to 3282c697). All seven full names match the real-Chrome cases. The launch timeout comes from the browser handshake or port wait inside the tests; the lane hooks take and release a lock. The two subjects cover that launch path, and the orchestrator separately refuses an edited test. The list is trusted-main data outside verifier hashing, so no paired install.
