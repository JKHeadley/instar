# Side-Effects Review — a failed merge hold says which gh step failed and why

**Version / slug:** `green-pr-hold-failure-detail`
**Date:** `2026-12-07`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

- `applyHoldMarker` (`src/monitoring/greenPrAutomergeWiring.ts`) still resolves `true` when the `[HOLD: …]` title lands. On failure it now resolves a `HoldMarkerFailure` instead of `false`, naming the step:
  - `read-title`: `gh pr view` exited non-zero;
  - `parse-title`: its output was not JSON (only the byte count is reported);
  - `edit-title`: the REST PATCH exited non-zero.

  The failure carries gh's error from `sanitizeGhFailure`: stderr (or stdout when stderr is empty), with token-shaped values (`gh[pousr]_…`, `github_pat_…`, Bearer/Basic values of 8+ characters, values of 20+ characters after the word "token", `*token`/authorization/password/secret/cookie assignments, credentials in a URL) replaced by `[redacted]`, whitespace collapsed, at most 140 characters, prefixed by the exit code.
- `GreenPrAutoMerger.applyHold` still returns 502 and refuses for any result other than `true`. The detail is now `gh failed to apply the hold marker (<step>: <detail>)`. A plain `false`, as the test fakes return, keeps the old text.

Why: the Studio's installed hold route failed twice on 7 Dec 2026 with only "gh failed to apply the hold marker". Throughput reproduced it on draft #3956 (receipt `.instar/state/handoffs/studio-merge-hold-test-3956-20261207.log`). Nothing on the PR changed, and the generic text hid whether the read, the parse or the edit failed, and what GitHub said. The Chief asked for the cause by 15:00.

## Decision-point inventory

No decision changes: every non-`true` result refuses with 502, exactly as before. Only the explanation is new.

## 1. Over-block
None.

## 2. Under-block
None: the hold stays fail-closed. A `HoldMarkerFailure` object is truthy, so the check is `applied !== true`, not `!applied`. That keeps a failure object from being read as success.

## 3. Level-of-abstraction fit
The wiring layer owns the gh calls, so it owns the step and the error text; the route layer only formats it.

## 4. Signal vs authority compliance
No authority change.

## 5. Interactions
- **Who sees the detail:** only HTTP response bodies:
  - the conversational /hold route's JSON;
  - the Local Verify queue hold's `mergeHoldDetail`, which cuts the whole detail at 200 characters (the 140-character cap keeps gh's text inside that).

  `GithubOwnerApproval` also calls `applyHold`, but reads only `.ok`. No audit record, attention item or message carries the detail. gh errors can echo request details, so the sanitizer redacts token-shaped text in case they do.
- **Callers:** `applyHoldMarker` has one consumer (`applyHold`). The other implementations (test fakes) return booleans and still type-check.

## 6. Rollback
Revert the commit. No state or config change.

## Second-pass review

**Reviewer:** independent general-purpose subagent (Claude Opus 5.5), one round, 2026-12-07, read-only (no tests run). Verdict: concurred with nits.

Its findings:
- Fail-closed holds: `applied !== true` is the only consumer check.
- The types are compatible, and the tests match the code.

Nits taken:
- Credentials in a URL, `GH_TOKEN=`/`GITHUB_TOKEN:` and `cookie` are now redacted.
- The bearer/token/basic rule now needs a 20-character value, so phrases like "token required" survive.
- Mini screen (7 Dec 12:39, receipt bc53cae9975b4e31) caught a 16-character `Bearer` value surviving that 20-character rule. Fixed in the code, not the test: a Bearer/Basic value is redacted from 8 characters; only the word "token" keeps the 20-character minimum, so "token required" and "basic auth required" still read as written (new tests for both directions).
- The text is capped at 140 characters, so the Local Verify path's 200-character cut keeps it whole.
- The caller list is corrected, and the claim "gh does not print the token" is reworded.

Tests were added for the URL, environment-variable and cookie cases, and for an ordinary phrase.
