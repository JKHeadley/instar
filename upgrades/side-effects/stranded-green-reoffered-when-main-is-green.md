# Side effects: a refused green is offered again when main is green

Ordered by the Chief (7eee98d3, plan approved 3062f4de). On 10 Dec 2026 #4526 passed its full Studio run at 01:59 PT. Its merge hand-off answered `status-pending`, because main was suspect and its posted `instar/local-verify` status was not yet `success`. A hand-off never retried. The watcher's routine tick reads only the oldest 100 open PRs (182 were open), so it never saw #4526, and it cost a second 50-minute run.

## Summary
In `LocalVerifyService.offerMerge`, a hand-off that settles with `acted: false` and an outcome starting `status-` remembers that record in `strandedGreens` (one per PR) and audits `merge-handoff-stranded`. Any other outcome for that PR forgets it. When a main verify leaves main healthy, the remembered records move to a retry list. `reofferStranded` then offers them one at a time: only while main is healthy and no hand-off hold is open, and only while the record is still the PR's latest (a newer record for the PR skips it, audited `merge-handoff-reoffer-skipped`). The next one is offered after each hand-off settles. A record refused again for its status waits for the next green main.

## Over-block
None. Nothing that merged before is held.

## Under-block
None added: every merge gate (status read-back, watcher lease, latches, holds, code owners, review, safe-merge) stays in the existing hand-off path that the re-offer calls.

## Fit
One file of logic (LocalVerifyService.ts) and one new test file.

## Self-action
Bounded: at most one re-offer per remembered PR per green main verify, one at a time behind the existing merge hold. No kill, no spawn, no notify.

## Signal and authority
The re-offer is a request to the watcher; it decides nothing itself.

## Data and state
Two in-memory fields; nothing on disk. A restart forgets them, which means today's behaviour (the record waits for the watcher's tick).

## Rollback
Revert this commit.

## Screen

Turns screen mstrB3 run-450 on tree B 93b39069 (Mini, 10 Dec 03:45 PT), which contains A: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0; all 96 tests/unit/localVerify files, local-verify-peer-trust, and the local-verify-routes integration.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 3f147938, harm-only, one round: "CONCUR on both. A re-offer remains in the existing hand-off path, is gated on healthy main and no current merge hold, skips a superseded record, and a repeated status refusal waits for a later green rather than looping immediately. B uses the same older-clock rule as the suspect check; the existing fair-share threshold remains, so I found no named starvation harm. (After the two test-only fixes: 'Stands.', message 9dbe80ff.)"
