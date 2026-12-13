# Side-Effects Review — keep the first failure message of an unnamed retried failure

**Version / slug:** `rerun-first-message`

**Change class:** correction — corrects: observed: the Studio quiet main check on 6c03b98f (12 Dec 2026, 05:36 to 06:22 PT) retried feedback-execute-lifecycle and job-launch-lifecycle as whole files and ended green, and the run log, the record read afterwards, held no line saying what failed in them — surface: the local verify run log for retried files with no named failure

## Summary of the change
- `src/localVerify/orchestrator.ts`: where a retried file is recorded as passed-on-rerun, a file whose lane failure had no named test now writes one `failure-first-message` run-log line (lane, file, the first message bounded to its last 1,000 characters with the existing `boundedTail`). Named failures keep their existing `failure-full` lines and write no new line.
- `tests/unit/localVerify/orchestrator.test.ts`: the whole-file fallback test (a hook timeout) asserts the new line and that no `failure-full` is written; the named-retry test asserts no new line.

## Decision points
1. Run log, not the record or flaky history (the adjacent FlakyRetry record entry already carries a 400-character `firstMessage`; what was missing is a run-log line): the run log is kept for green runs, it is where `failure-full` already lives, and adding it to the record would change the record format other readers parse.
2. Only for unnamed failures: named ones already keep their full text, so duplicating it adds noise.
3. Bounded to the existing 1,000-character rerun message limit, keeping the end, where the cause usually is.

## Fit
Same pattern and bound as the existing `failure-full` and rerun-message text.

## Signal vs authority
Signal only. No decision reads the line.

## Multi-machine posture
Each machine writes its own run log; nothing is shared or replicated.

## Rollback cost
Revert the four source lines; old logs simply lack the line.

## Self-action
None: one log write per retried unnamed file, inside the existing bounded retry loop.

## Seen before
Searched: failure text retried green | isolation rerun first message (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 the Chief ruling log (this change ranked YES at 06:24 PT); 2026-12-05 merged fix(green-pr-automerge) (fixed reason codes, unrelated text field); 2026-12-12 memory feedback_safe_merge_network_retry.md (unrelated); 2026-12-03 chat (unrelated).
Differs: none of the found items keeps a retried file's failure text; the ruling asks for exactly this change.

## Second-pass review

**Reviewer:** Scaling (echo-scaling-the-test-line), an independent session that wrote none of this change, 12 Dec 2026 06:43 PT: CONCUR on exact tree 9e355bea50910499373588f8340b0e5923679dd7: the new bounded run-log event is on the passed-on-rerun path only, excludes named failures and reads the original report; retry and outcome decisions are unchanged. At its ask this record and the release note now scope the gap to the missing run-log line, since the adjacent FlakyRetry entry already builds a 400-character firstMessage; no code changed after the CONCUR. The Mini screen carries the runtime evidence.
