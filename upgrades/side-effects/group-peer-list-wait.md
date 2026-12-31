- **Harm:** One quick reply from an unreliable computer could make the next list wait the full five seconds again.
- **Smallest change:** Remember the last silence separately for each computer, even after a quick reply clears the retry delay.
- **Left out on purpose:** Existing saved page limits, retry delays and the ten second background request limit stay in place. People and sign-in repair lists still keep no old rows. Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines.

# Side-Effects Review — Group: shorten list waits when a computer answers intermittently

**Version / slug:** `group-peer-list-wait`

**Change class:** correction — corrects: observed: One quick reply from an unreliable computer could make the next list wait the full five seconds again. — surface: Lists assembled from several computers, including Needs You, Accounts, sessions and chat search.

## Summary of the change

Lists such as Needs You and Accounts can open sooner when one computer keeps dropping out. You do not need to change any settings.

## Composition

The single member is upgrades/side-effects/peer-list-wait.md, with its plain record upgrades/side-effects/peer-list-wait.eli16.md and its release fragment upgrades/next/peer-list-wait.md.

## Decision-point inventory

- With no saved page, allow up to 400 milliseconds after one silence. Once the computer answers again, allow up to two seconds until ten minutes after the last silence. Keep any shorter deadline already in effect.
- A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.
- Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines.

## 1. Over-block

A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.

## 2. Under-block

A healthy computer that has never been silent can still take its normal time to reply.

## 3. Level-of-abstraction fit

Simplest sound route: A reply clears the existing retry delay so new requests can begin. It also used to erase the reason for a shorter wait. Keeping one time per computer lets requests resume immediately while still allowing a recovering computer more time than a silent one. It adds no polling or latency tracker.

## Framework generality

A missing response leaves the list incomplete. The server keeps the identity of the missing computer in the response.

## 4. Signal and authority

Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing response state and elapsed time determine the wait. A late reply says nothing about the status of the work.

## 5. Interactions

Existing saved page limits, retry delays and the ten second background request limit stay in place. People and sign-in repair lists still keep no old rows.

## 6. External surfaces

Lists assembled from several computers, including Needs You, Accounts, sessions and chat search.

## 7. Multi-machine posture

A silent failure or a request that takes the full normal wait records a silence. An early list response alone does not. A computer that still has not answered keeps the short wait even after ten minutes. Removing it from the pool clears its history.

## 8. Rollback cost

Reverting restores the previous wait after a quick reply. The extra time is kept only in memory and needs no data conversion.

## Conclusion

If a computer is still answering, some of its items may be missing. The request continues in the background, and a later update can show those items. In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

## Class-Closure Declaration

`unbounded-self-action`: The list still identifies incomplete coverage. A later successful response can supply the missing items. The existing retry schedule and background request deadline bound the work.

## Evidence pointers

tests/unit/conversation-peer-pages.test.ts, tests/integration/telegram-reads-silent-machine.test.ts and tests/e2e/conversation-list-pins-alive.test.ts. In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

## Seen before

In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

## Constitution check

The December 30 review at 23:52 Pacific checked 113 standards and raised three questions.

1. A single quick reply used to bring back the full five second wait on the next slow read. The existing 400 millisecond limit now applies after one silence. Applying it after recovery also left out a tested reply that took 1.5 seconds. The two second allowance includes that reply. A 2.5 second reply can still miss the list until the ten minute window expires. Tests cover both sides of that boundary. These are timing choices, with no claim that they are optimal. The background request keeps its normal deadline.
2. A list returning early leaves the request running. A later read can include the result where the reader retains pages. Readers that refresh automatically keep doing so. No new refresh mechanism was added. The wording no longer asks anyone to check again.
3. The retry delay answers when the next request can begin. A successful reply clears it. Reusing it to remember a silence would delay new requests or lose the silence on recovery. One time on the existing record separates those decisions without a new timer or another request.

## Second-pass review

**Reviewer:** App Performance

**Verdict:** PASS by source review on 2250e70d against c3854276. The reviewer compared the landed changes with the recovered draft. All additions and removals matched. The builder supplied the program and tests separately.

The verified receipts cover the three changed test files and the separate checks for session input, close and restart. App Performance compared 060c6e8f with the tested version and confirmed that the reader, three changed tests and three session action tests are identical. The six callers still use the same waits. The package review is separate. A computer taking more than two seconds after recovery can be missing more often during the ten minute window.

The release base is 1.3.3084. The builder compared the complete change on 060c6e8f with the tested change on 2250e70d. Both differences match byte for byte. The four files also match in full. The baseline tests on 675a0794 match those on 63b2ddfd. The receipts come from the tested pair.
