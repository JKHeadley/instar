# Side-effects review: an age bound for the feedback claim order (CMT-2388)

## Summary
Tier 1 (a revert fully undoes it): 2 source files, 1 test file, 1 spec criterion, about 100 lines. One review round, first commit attempt.

## What changes
- `FeedbackDrainStore` gains `AGED_CLAIM_AFTER_MS` (24 h), `AGED_CLAIM_EVERY` (4), `AGED_WORK_ORDER` (`created_at, work_id`) and `isAgedClaimSlot(i)`.
- `claimNext` takes an optional `agedSlot`. When it is true and no `onlyWorkIds` is given, it first looks for the eligible work queued longest, among work queued at least 24 h ago. If there is none, it falls back to the ranked `WORK_CLAIM_ORDER` from #4014.
- `FeedbackDrainService`'s ongoing-consumer claim passes `agedSlot: isAgedClaimSlot(out.claimed)`, so positions 4, 8, ... of each run are the reserved aged claims.
- `claimableWork` (the read-only promotion preview) builds the same interleaved sequence, so the preview still equals what a consumer run claims.

## Why
Pipeline Strategy's second-pass condition on #4014 (2026-11-28 01:46): with priority-first claiming, lower-ranked work had no age bound. It waited for as long as higher-ranked work kept arriving.

## Questions
1. **Over-block:** no issue identified. Nothing is refused. Only the order of claims changes, and every claim still finds work whenever any is eligible.
2. **Under-block:** the bound is a share, not a deadline. With a backlog of N aged items, the oldest drains at one per four claims. With the live bound of 10 claims per run, that is 2 per run. A very large aged backlog still takes a while to clear, but it now always moves.
3. **Level of abstraction:** the right layer. Order lives in the store, next to `WORK_CLAIM_ORDER`. The run position, the only thing the store cannot know, comes from the service loop that already counts claims.
4. **Signal vs authority:** not a decision point that gates or blocks anything. It is scheduling order inside an existing authority (the operator-promoted consumer). No brittle check gains blocking power.
5. **Interactions:** the approved-batch path (`onlyWorkIds`, operator's exact Promote set) ignores the aged slot. Approved-batch exclusivity, leases, retries and the promotion hash rules are unchanged. `simulateClaims` keeps its own order and is not used for real claims. A promotion proposal built after this lands lists the interleaved order, and the consumer claims exactly that.
6. **External surfaces:** which feedback work becomes an Initiative first changes on development agents that run the live consumer (today, Echo). Older work drains sooner and fresh high work slightly later (3 of every 4 claims instead of all). No other agent, user or system sees a different interface.
7. **Multi-machine posture:** unchanged. The drain store is owned by the canonical drain owner (`isCanonicalOwner`, owner epochs). The order is computed from that one database, so every machine that could hold the lease computes the same order.
8. **Rollback cost:** revert this commit. No migration, no stored state: the order is computed at claim time from existing columns.

## Tests
`tests/unit/feedback-drain-store.test.ts` adds five cases, and all five fail without the change:
- two normal items queued over a day ago and six fresh high items are claimed as high, high, high, oldest-normal, high, high, high, next-normal;
- without the reserved slot, the same normal items come last (this is the gap closed);
- work queued under a day ago stays ranked;
- an approved batch ignores the slot;
- the preview equals a consumer run's claim order.

All 19 unit files that touch the drain modules pass (373 tests). The performance fixture is unaffected: its seeded items are queued moments before the tick, so no aged claim applies.

## Second-pass review
Not required: no gate, sentinel, session lifecycle or messaging decision. An independent reviewer subagent still reads the exact staged tree before the Studio commit, per the Studio commit rule.
