# CONST14: round 14, the second reviewer's fixes (#4364)

These are edits only: nothing was compiled, run or tested. The spec text changed in §3 J, the tunables table, the test plan and the residuals list, so its digest needs re-stamping.

## 1. Handover, dead predecessor (MEDIUM): code and tests

**What changed in code**
- `PrDescriptionHandover.lastHeardMs()` returns the predecessor's last journal exchange. When no predecessor has been seen, it returns the stalest peer's last exchange. It returns null when none has exchanged since boot.
- The server wires this to the runtime as the new dependency `handoverLastHeardMs`.
- A new runtime check, `handoverStalled`, is true when all of these hold:
  - an evidence source exists;
  - the handover is pending on evidence;
  - nothing has been heard for `handoverUnreachableSyncIntervals` (10) × `handoverSyncIntervalMs` (30 s, the peer-presence tick). The count starts from the later of the takeover and the last exchange.

**What happens to the kept request**
- When `handoverStalled` is true, the drain raises the `handover-pending` request once, with the outcome `handover-unreachable`, to the Chief of Staff through the readback's raise.
- It records a retry, so later passes and restarts do not raise it again.
- It never dispatches. The request stays kept and is re-invoked once the evidence arrives. The plain-language raise text names how to retire the request.

**Tests** (`tests/unit/pr-description-dispatch-fence.test.ts`):
- unheard predecessor: raised once, no resolution, approval unused, still kept, nothing re-invoked;
- the bound counts from the last exchange, so a predecessor heard recently is not raised;
- inside the bound nothing is raised, and the evidence arriving releases the request to the re-invocation.

## 2. Handover, null evidence: code, spec, tests

**Code**
- `caughtUp()` with no peer known now returns false (pending), not null. Its type is now boolean.
- The server dependency returns null only when no evidence source exists. That means trust records do not replicate, and only then is the timer used.

**Spec §3 J** now says plainly that the timer where trust records do not replicate is "an unproven gap, not a guarantee". The readback's conflict report is named as the backstop. The word "bounded" is removed there and from the code comments (runtime, server, tuning).

**Residuals:** two new entries, the unproven timer gap and the dead-predecessor raise. The tunables table has two new rows.

**Tests:** `caughtUp(0) === false` and `lastHeardMs` cases.

## 3. Caller binding (LOW): code and test

- `bindCaller` now requires the session name: a missing, empty or non-string name binds nothing.
- The unit test now asserts this. The old "id with no name binds" assertion became a refusal, which is stricter.
- The split curl in `src/data/awareness/pr-description-route.md` now sends both the `X-Instar-Session-Id` and `X-Session-Name` headers. The name is now required, so the id alone would bind nothing.
- The hook payload already sent both.

## 4. GH_REPO (LOW): code and tests

**Unreadable values**
- A value the guard cannot read (`$R`, a substitution, no OWNER/REPO) is now unknown (`GH_REPO_UNREADABLE`). Under an unknown value, `gh` behaves as follows:
  - **Repository named in the command:** `--repo`, a pull request URL or an explicit API path is still checked, and may refuse.
  - **No repository named:** an edit that would or might change a description is recorded as an unverified raw edit, never refused. This matches how commands nested too deeply are handled.
  - **Title-only edits:** stay plainly allowed.
- `export GH_REPO=$R` and `env GH_REPO=$R` propagate the unknown value, including into nested `bash -c`. `unset GH_REPO` clears it.

**Bare assignment, then export**
- A bare `GH_REPO=x;` is tracked, and a later `export GH_REPO` exports it.
- If it is never exported and differs from the checkout's remote, the repository is unknown, because the parent may already export `GH_REPO`.
- A bare assignment after an earlier export changes the exported value.

**Changed assertion:** the round 11 line `GH_REPO=$R gh pr edit 12 --body new` → refuse is now → allow-recorded `unverified-raw-edit`, as the review directed. This is a deliberate change from refusing to recording, made by the review, not by me.

**New tests** are in `tests/unit/dangerous-command-guard-pr-description.test.ts`.

## 5. Kept-record pruning: code and tests

- `store.pruneKeptRequest()` drops a closed kept request from the in-memory index; an open one is never dropped. The journal record is untouched.
- `keptTargets()` prunes:
  - requests closed as `gave-up`;
  - requests closed as `proposed` whose approval is used and none is left unused. The approval must have been written after the closure (`descriptionApprovalUsedSince`).
- Tests: a store unit test, and an integration assertion that the request leaves the scan after its approved edit is dispatched.

## 6. Privacy

**Removed**
- "Justin" (8 times) in the eli16 spec, replaced by "the owner" with grammar fixed. "Echo" (twice) there too.
- "Echo" in the comments of the canary, canary pull, readiness and store files, the routes canary comments and two test texts, replaced by "the serving agent".
- Every PR-owned commitment id in src and tests (59 sites), including the `prDescriptionDiff` and `prDescriptionReadback` headers, `feature-ladders.json` and a test title.

**Kept, because a lint requires them**
- The spec's `<!-- tracked: CMT-… -->` markers and frozen carrier excerpts, and `docs/specs/carriers/pr-description-route.json`. These are required by `scripts/lint-deferral-carrier-resolvable.mjs`, together with the pre-commit check that refuses a deferral marker with no tracked carrier. The excerpts are verbatim carrier text, so they keep "Echo".

**Not touched, flagged for you**
- `.instar/instar-dev-decisions/…pr-description-route.json` and `.instar/instar-dev-traces/…` (their `tierReasoning` names the spec id). These are process records that `scripts/instar-dev-precommit.js` reads, and I did not edit them.
- `tests/unit/eli16-pr-description-check.test.ts` names the owner, but it is not part of this pull request.

## 7. Second takeover and lease loss: tests

- **Second takeover:** epoch 3 is kept, then the lease moves to epoch 4. Epoch 3's evidence no longer counts: nothing is re-invoked and the request is kept again. Once epoch 4's predecessor is applied, the request is re-invoked and dispatches under epoch 4.
- **Lease loss while kept:** nothing is drained, raised, re-invoked or dispatched, and the request stays kept. When the lease is regained under a new epoch, the new handover is waited out, then the request is re-invoked.
