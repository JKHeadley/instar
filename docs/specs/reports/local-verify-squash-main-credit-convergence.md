# Squash landing verification credit review

related-work-review-sha256: 6269c0411ef816814de573784da552fc7bf5c97cfc2b83f78aad34b53439fc77

## Review record

The independent build review found the same-head enqueue dedupe, lease-rollover and stale fallback races. The candidate binds the actual local start and finish to the same lease, records a cadence request only after queue insertion, and fences async fallback before it can enqueue. Subsequent review identified healthy idle and boot starvation; the scheduler now gives these baselines normal aged-main priority. The main-health readback exposes a baseline that is still due.

Identity reviewed the r5 runtime tree `195f512af54cedc9516b6980a41029003b652570`. It confirmed the scoped audit guard and cadence design on December 7 at 14:33 PT. Final Identity publication concurrence still requires the exact test receipts.

## External review

The installed Codex reviewer ran ten passes. The last pass still questioned a due baseline completing on a superseded head. The current-head success is the only event that resets the budget, a newer head has its own ordinary enqueue, and existing queue retargeting rereads the protected ref. The last report explicitly lacked the completion handler and did not establish a lost run. Healthy fallback retargeting and the suspect-main fixed second strike are described separately. Exact GitHub association and the six unchanged Git objects were read back for #4401. The external review is an independent pass on the design; its findings are recorded here without claiming a green test run.

## Standards-Conformance Gate

The first request timed out. The subsequent read completed and reported advisory findings. The recorded Chief decisions specify five credits, the 24-hour local cadence, and the two-minute stability wait. The request cooldown follows existing bounded retries and keeps overdue status visible. The design declines ambiguous or truncated remote reads and performs normal verification instead. The related-work evidence records partial phrase and project searches. The explicit protected-verifier review covers new context-sensitive gates. The ELI16 overview and the broader rollout sequence distinguish isolated test-agent evidence from the development coordinator and fleet stages.

## Validation boundary

The Mini focused screen, TypeScript and exact published proof are separate gates. This report does not certify their outcome.


## Focused Mini finding and r6 disposition

The r5 Mini run exposed an unintended release-alias regression. A due baseline may now share its parent’s already queued or running local full. An overdue baseline keeps priority when main is suspect only because no recent local observation exists. Actual red and first-failure alternation retain their existing behavior. The focused tests now exercise the two-minute wait and perform the mandatory boot baseline in the peer-routing lifecycle fixture before expecting delegation. The ladder declaration now names its exact existing entry. R6 replaces the r5 test pin and still requires a new focused result and typecheck.

The independent r6 review concurred on the release-alias, age-only suspect and peer-baseline fixture changes by inspection. No Green result was claimed.
