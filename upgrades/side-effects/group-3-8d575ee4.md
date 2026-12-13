# Side-Effects Review — Group 3 composition (tree 8d575ee4)

**Version / slug:** `group-3-8d575ee4`

**Change class:** correction — corrects: observed: Group 3 combines five reviewed corrections into one publish, and the publisher needs one trace that covers every changed src file of the combined tree — surface: the combined tree only; each member keeps its own record

## What this composition holds

Each member is unchanged from its own reviewed tree and keeps its own side-effects record, decision record and trace in this tree:

| Member | src file | Record | Review |
|---|---|---|---|
| Passkey cold Chrome start (carrier for #4000) | src/core/ChromeCdpReloginBrowser.ts | passkey-fixture-cold-chrome-launch.md, passkey-cdp-launch-carrier-4000.md | Identity and Security Levels, CONCUR 12 Dec 12:20 PT |
| Isolation cap budget | src/localVerify/policy.ts | isolation-cap-budget.md | Increasing Throughput, CONCUR 12 Dec 12:08 PT |
| Graph framing error split | src/server/ConversationGraphDefault.ts | graph-framing-error-split.md | Scaling the Test Line, CONCUR 12 Dec 14:56 PT |
| Merge handoff waiting reason | src/monitoring/GreenPrAutoMerger.ts | merge-handoff-waiting-reason.md | One Decision Card, CONCUR 12 Dec 13:59 PT |
| Alignment map rows 101-111 | (docs only) | alignment-map-rows-101-111.md | its own record |

## Decision points
- **No member touches another's file.** The four src files are distinct, and each test file belongs to one member. The combination adds no behavior that a member's review did not see.
- **One publish, five corrections:** combining them saves four publish runs; Chief ruled Group 3 builds now, without the load-scale car.

## Self-action
unbounded-self-action: closed. No new action beyond the members' own.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit, or the one member's hunks; the members are independent.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main)
Found: group-c-verifier-union (12 Dec), the same shape: a combined tree whose members keep their reviews
Differs: different members; nothing else.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput), an independent session that wrote none of this composition, 12 Dec 2026 16:38 PT: CONCUR on the composition of tree 109444ed.

> Composition-only read (Throughput authored the merge-handoff-waiting-reason member, whose independent review is ODC b0e11a95): four distinct source and five distinct test files; Chrome launch, bounded isolation, framing diagnostics and watcher refusal reporting do not change each other's decisions. The same source/test patch is on re-cut 6dcef743 against 855a90ab. Diff check passes; no tests run.
