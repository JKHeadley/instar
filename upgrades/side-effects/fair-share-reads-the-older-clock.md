# Side effects: fair share reads the older of the two unverified clocks

Ordered by the Chief (7eee98d3, approved 3062f4de). On 10 Dec 2026 main was suspect from 01:37 to 02:49 PT. The 3-hour suspect check reads the older of two clocks: the pool clock, which any green main moves (a peer's too), and this machine's own-verify clock (SEC-113 D2.2: only its own main verify moves it). Fair share read the pool clock alone. The M5's green main at 00:39 reset that clock, so main was never "due" on the Studio, and the Studio's own clock (last own green replaced at 22:37) reached 3 h at 01:37, to the second.

## Summary
`fairShareState().oldestUnverifiedMainAt` is now `olderClock(pool clock, own clock)`, the same expression the suspect check uses; a peer-only machine reads the pool clock as before. The 90-minute `MAIN_FAIR_SHARE_MS` is unchanged. SEC-113 is unchanged: only this machine's own verify moves its own clock.

## Over-block
A main verify can go first on this machine sooner than before, when its own clock is older than the pool clock. That is the intended effect, under the existing 90-minute rule.

## Under-block
None.

## Fit
One line in LocalVerifyService.ts and one new test file.

## Self-action
None added: the same start decision, fed the clock the suspect check already reads.

## Signal and authority
Unchanged.

## Data and state
Nothing new.

## Rollback
Revert this commit.

## Screen

Turns screen mstrB3 run-450 on tree B 93b39069 (Mini, 10 Dec 03:45 PT): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0; all 96 tests/unit/localVerify files (fairShareOlderClock.test.ts included), local-verify-peer-trust, and the local-verify-routes integration.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 3f147938, harm-only, one round: "CONCUR on both. A re-offer remains in the existing hand-off path, is gated on healthy main and no current merge hold, skips a superseded record, and a repeated status refusal waits for a later green rather than looping immediately. B uses the same older-clock rule as the suspect check; the existing fair-share threshold remains, so I found no named starvation harm. (After the two test-only fixes: 'Stands.', message 9dbe80ff.)"
