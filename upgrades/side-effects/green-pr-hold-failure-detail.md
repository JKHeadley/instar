# Side effects of a failed merge hold naming its gh step and a fixed error label

**Change class:** correction — corrects: observed: on 7 December 2026 the Studio's hold route failed twice, and a deliberate retry on draft #3956 failed again, each time saying only "gh failed to apply the hold marker" — surface: the 502 detail of the conversational hold route and the Local Verify queue hold

**Version / slug:** `green-pr-hold-failure-detail`
**Author:** Echo (rebuild helper for Project Momentum, from PR #4405 at head `cbc4d1e35c`)

## Summary of the change

- `applyHoldMarker` (`src/monitoring/greenPrAutomergeWiring.ts`) still returns the prefix it added when the `[HOLD: …]` title lands, and `true` when the title was already held. A failure now returns a `HoldMarkerFailure` instead of `false`. It names the step that failed: `read-title` (gh pr view exited non-zero), `parse-title` (its output was not JSON; only the byte count is reported) or `edit-title` (the REST PATCH exited non-zero).
- The failure's detail comes from `sanitizeGhFailure`, which never repeats gh's output. It returns the exit code, plus an HTTP status number with a fixed label of our own, or a fixed GraphQL category. Anything else becomes "gh output not shown".
- `GreenPrAutoMerger.applyHold` still refuses with 502 on any failure. The detail is now `gh failed to apply the hold marker (<step>: <label>)`. A plain `false` keeps the old text. An exception now gives the fixed text "unexpected error while applying the hold" instead of its message, which could carry gh's raw output.

## Seen before

- **Searched:** current main (`62c15b6d26`) for `HoldMarkerFailure`, `sanitizeGhFailure` and the hold failure text in both files, and `upgrades/next` for hold notes.
- **Found:** none found carrying this fix. Main added `queue-release-removes-hold-marker` (the marker-string return) after #4405 was cut. PR #4288 (5 December 2026) moved the title edit to REST for the read:org scope; that fix is unchanged here.
- **Differs:** #4288 fixed one cause. This change makes every later cause visible without printing gh's text.

## Decision-point inventory

No decision changes. Every non-success result still refuses with 502, as before; only the explanation is new.

## 1. Over-block
None.

## 2. Under-block
None. A failure object is truthy, so `applyHold` checks it by type (`typeof applied === 'object'`) as well as `!applied`. A marker string and `true` remain success, so main's marker return is preserved.

## 3. Level-of-abstraction fit
The wiring layer owns the gh calls, so it names the step and writes the label. The merger only formats it.

## 4. Signal vs authority compliance
No authority change.

## 5. Interactions
- The detail appears only in the HTTP response bodies: the conversational /hold route's JSON, and the Local Verify queue hold's `mergeHoldDetail`, which cuts at 200 characters. The longest detail here is well under that.
- `GithubOwnerApproval` reads only `.ok`. No audit record, attention item or message carries the detail.
- The test fakes return booleans or strings and still type-check.

## 6. Rollback
Revert the commit. No state or config change.

## Rebuild of 13 December 2026

The PR was rebuilt on main `62c15b6d26`. Main's `applyHoldMarker` now returns the exact prefix it added, a string, and the PR's `applied !== true` check would have refused every new hold. So the check became `!applied || typeof applied === 'object'`. A new test confirms that a marker string is still success. The exception text no longer mentions a server log, because nothing writes one there.

## Rebuild of 13 December 2026, revision 2

The same change was rebuilt on main `ac3dec6403`, the landing of #4666. Only the imports of `tests/unit/green-pr-automerge-wiring.test.ts` conflicted. Main's imports, including `openPrNodeProblem` and `GqlOpenPrListNode`, were kept, and `sanitizeGhFailure` was added. Every other hunk applied unchanged, so the watcher paging, the merge hand-off retry and the hold marker return stay as main has them. The test title without the parenthetical is kept and no test assertion changed. The review below is historical; this revision awaits a fresh non-author review.

## Earlier review (historical, on main `62c15b6d26`)

**Reviewer:** an independent general-purpose subagent (Claude Opus 5.5), non-author. It read the rebuilt diff only, ran no tests, and concurred. Its one note, that the exception text pointed to a log nothing writes, was taken. The type check then found a narrowing error the reader had not seen, so the failure is now captured by type before it is formatted. The type check is clean on the final tree. Tests are the screening machine's to prove.

On the original PR, the design that returns only locally written labels was reached after ten review rounds. Pipeline Strategy's independent Codex carrier reviewer concurred on tree `164428e63c` on 7 December 2026, as did a fresh independent reader in round 10. The earlier text-filtering designs leaked in each round, so none of gh's text is kept. Every leak input from those rounds is a regression case in `tests/unit/green-pr-automerge-wiring.test.ts`.

**Side effects:** Failure details use fixed labels and omit raw command output.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 2b71f969. The only manual code resolution adds sanitizeGhFailure to the main test imports while keeping openPrNodeProblem and GqlOpenPrListNode. The watcher paging tests, corrected title and recent handoff changes remain intact. The existing success marker and fixed failure labels remain in use. No sandbox test, policy or runtime settings changed. Run the sandbox integration case again after checking the Mini environment.
