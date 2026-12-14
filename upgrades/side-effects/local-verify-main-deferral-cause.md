# Side-Effects Review — A put-off main check records its cause and repeat count (ledger B40)

**Version / slug:** `local-verify-main-deferral-cause`

**Change class:** no-behaviour-change — two added fields on an existing audit line; no run, admission, deferral, merge or setting changes

## Summary of the change

`LocalVerifyService.readQueuedMainTarget` re-reads main before a queued main check starts. When that read cannot be confirmed, the check is put off 60 seconds and one `main-dispatch-deferred` line is written with reason `main-read-unconfirmed`. Three different conditions wrote that same line:
- the read failed or returned something that is not a commit;
- main moved, during the read, to a head other than the one read;
- the head read is already marked superseded.

The line now adds `cause` (`read-not-a-commit`, `head-changed-during-read`, `read-head-superseded`, tested in the original order) and `consecutive`. `consecutive` is the number of times in a row this queued main entry has been put off. It is kept in an in-memory WeakMap keyed by the entry and cleared by a confirmed read. On 13 Dec, twelve put-offs in a row on one commit (01:02 to 01:19 PT, about 17 minutes of main-line wait) could not be explained from the log; the next such run can be.

## Decision points

- The conditions, their order, the 60-second wait and the start of the main check are unchanged. No limit is added. A limit is to be decided later, on what these fields show (Chief 17:19:44).
- `reason` keeps its value, so every existing reader (the Compass's script, the loss counters) is unaffected.
- The count lives in memory only. A restart starts it again at one, which matches how the queue's main entry is rebuilt.

## Over-block

None. Nothing new is refused or held.

## Under-block

None. No check is removed or weakened.

## Signal vs authority

Signal only. No decision reads `cause` or `consecutive`.

## Self-action

None. No new timer, job or retry.

## Multi-machine posture

Machine-local, like the line it extends. Each coordinator writes its own log.

## Rollback cost

Revert the commit. There is no state, migration or setting to undo.

## Seen before

Searched: "main-read-unconfirmed", "main-dispatch-deferred", "readQueuedMainTarget" (src, tests, upgrades/side-effects, docs/specs; open pull requests on GitHub; 13 Dec 2026).
Found: 2026-12-13, the line itself, written only in LocalVerifyService.readQueuedMainTarget, with no test asserting it. No open pull request touches it (the one search hit, #4166, is about app conversations). The Ladder Compass's ledger row B40 names the gap.
Differs: the existing line is kept and given its cause and a repeat count; nothing else changes.

## Verification and review

- **Unit tests** (tests/unit/localVerify/LocalVerifyService.test.ts, describe "main-dispatch-deferred names its cause and the consecutive count"):
  - a non-commit read and a thrown read give `read-not-a-commit`, counting 1 then 2, and the 60-second wait;
  - main moving mid-read gives `head-changed-during-read`;
  - a superseded head gives `read-head-superseded`;
  - a confirmed read returns the head, writes no line, and restarts the count;
  - the count is kept per queued entry.
- No tests or tsc ran on the Studio. The screen is their first run.

## Second-pass review

**Reviewer:** Throughput (Echo), non-author, 13 Dec 2026 17:22 PT. CONCUR on the two-file diff 42d5db38 over 0132ab83. I traced both dispatch callers and compared the old and revised readQueuedMainTarget methods in isolation. Seven reads preserved the returned head, deadline and existing event fields. The three causes retained their priority, the count crossed cause changes, a separate entry started at one, and a confirmed read reset the original count. Removing the entry during a read still suppresses the event. No dispatch limit or skipped read was added. The count is local to the queued object and resets after restart. I read the five tests. The isolated comparison used simulated reads and a stub SHA validator. The repository tests and full type check still need the scheduled screen.
