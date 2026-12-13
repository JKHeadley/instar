# Side-effects review for compatible boot receipt reuse

**Change class:** correction — corrects: observed: the verifier repeated a full main check after restart despite an exact clean receipt for that same head — surface: Local Verify startup baseline scheduling

## Decision points

The startup scheduler may reuse an independent local full only while its current head, stored healthy watermark, verifier, policy, Node version, and continuous lease agree. The receipt's original completion time remains the baseline time.

## Over-block

A missing or mismatched receipt still queues the usual local verification. Old receipts cannot qualify until the machine completes a compatible full.

## Under-block

A peer verdict, borrowed run, missing gating lane, or unproven lease cannot establish the startup receipt. It expires at the existing 2.5-hour bound. The daily baseline still runs when due.

The saved local main must also be recorded as clean in `flaky-history.json` for the same head and the same completion timestamp as the full-evidence anchor. A retried green main remains green for health, but its receipt cannot suppress the startup full check. A stale clean history row cannot bless a newer retry-bearing receipt; missing, unreadable, malformed, or mismatched history fails closed to a local full run. Retry history itself remains process-local and unknown after restart.

## Abstraction and authority

The verifier owns scheduling. GitHub's current main observation, installed verifier identity, the local success receipt, and the current lease feed that decision. The change does not set merge readiness.

## Interactions

The squash-credit budget resets on boot and lease acquisition. Startup receipt reuse restores its prior baseline age. A restart cannot move the 24-hour due point forward. Protected queued dispatch clears startup scheduling only after taking ownership of the target.

Receipt reuse requires matching `greenMain.headSha` and `greenMain.finishedAt` to the persisted full-evidence anchor, `origin: local`, and an empty `notClean` list. This prevents an older clean row for the same head from authorizing a newer receipt whose run retried a test.

## External surfaces

The verifier logs receipt reuse with its original completion time. The existing status and health interfaces continue to report the current verifier state.

## Multi-machine posture

Only the machine that ran the local full can reuse it. A different holder or an unreadable fleet epoch requires another local full.

## Rollback

Reverting these changes returns boot and lease acquisition to the existing fresh-full behavior. Stored local anchors retain their established head and finish fields.

## Second-pass review

Reviewer: One Decision Card, independent composition review of reconciled r5 in 2735308d, exact r6 scheduling delta in cab375e0 and r7 fixture delta in 70fe57a3. Identity checked the receipt scope and approved the narrow spec amendment in a3d65af9. The amendment has no new convergence stamp; the final paperwork and tree require exact review.

**Reviewer:** Scaling the Test Line — CONCUR on exact tree `db90fe4c4f8a42d9c77cbdb59d949fc77b8b289f` (base `f1a45195`), static whole-change review. The saved local green row must match the full-evidence anchor by exact head and finish time, be local, and have no retries. Missing, malformed, unreadable, or retry-bearing history falls back to a full local run. Retry history remains unknown after restart, so reusing a clean receipt does not permit retry-bearing credits or baselines. The reviewer found no concrete harm; it did not run tests.
