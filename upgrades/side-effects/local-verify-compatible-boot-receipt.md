# Side-effects review for compatible boot receipt reuse

## Decision points

The startup scheduler may reuse an independent local full only while its current head, stored healthy watermark, verifier, policy, Node version, and continuous lease agree. The receipt's original completion time remains the baseline time.

## Over-block

A missing or mismatched receipt still queues the usual local verification. Old receipts cannot qualify until the machine completes a compatible full.

## Under-block

A peer verdict, borrowed run, missing gating lane, or unproven lease cannot establish the startup receipt. It expires at the existing 2.5-hour bound. The daily baseline still runs when due.

## Abstraction and authority

The verifier owns scheduling. GitHub's current main observation, installed verifier identity, the local success receipt, and the current lease feed that decision. The change does not set merge readiness.

## Interactions

The squash-credit budget resets on boot and lease acquisition. Startup receipt reuse restores its prior baseline age. A restart cannot move the 24-hour due point forward. Protected queued dispatch clears startup scheduling only after taking ownership of the target.

## External surfaces

The verifier logs receipt reuse with its original completion time. The existing status and health interfaces continue to report the current verifier state.

## Multi-machine posture

Only the machine that ran the local full can reuse it. A different holder or an unreadable fleet epoch requires another local full.

## Rollback

Reverting these changes returns boot and lease acquisition to the existing fresh-full behavior. Stored local anchors retain their established head and finish fields.

## Second-pass review

Reviewer: One Decision Card, independent composition review of reconciled r5 in 2735308d, exact r6 scheduling delta in cab375e0 and r7 fixture delta in 70fe57a3. Identity checked the receipt scope and approved the narrow spec amendment in a3d65af9. The amendment has no new convergence stamp; the final paperwork and tree require exact review.
