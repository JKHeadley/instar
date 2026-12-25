- **Harm:** on 25 December 2026 one read of the Work Board took 0.45 to 0.89 seconds, and a few minutes later, with more withdrawn cards, 2.3 and 2.6 seconds. During that time the whole server answers nobody. It was the longest span in 10 freezes within half an hour. It grows with every card the agent withdraws and does not go away by itself.
- **Smallest change:** the end of a day is worked out only when somebody reads it.
- **Left out on purpose:** the day and its end, the count of withdrawn cards by day, the daily limit and its refusal, the board itself, and what is stored.

# Side-Effects Review — Group: reading the Work Board no longer holds the server for seconds

**Version / slug:** `group-work-board-read-holds-nothing`

**Change class:** correction — corrects: observed: one read of the Work Board took 0.45 to 0.89 seconds and later 2.3 and 2.6 seconds, and it was the longest span in 10 freezes of a server within half an hour (25 December 2026) — surface: GET /work-board, GET /mobile/work-board and the Needs-you list

## Summary of the change

WorkBoardRuntime.dayOf returns resetsAt as an enumerable getter around the unchanged search loop. Callers that need only the day (agentWithdrawalsByDay, agentCardsCreatedOn, notePointersOn, the note drain) no longer pay for it. Tier 1.

## Composition

The single member is upgrades/side-effects/work-board-read-holds-nothing.md, with its plain record upgrades/side-effects/work-board-read-holds-nothing.eli16.md and its release fragment upgrades/next/work-board-read-holds-nothing.md.

## Decision-point inventory

None. The daily limit decides as before and reads the end of the day once for each card the agent opens.

## 1. Over-block

None.

## 2. Under-block

The count still visits every withdrawn card and builds one formatter for each, about 25 milliseconds for 400 on a busy machine.

## 3. Level-of-abstraction fit

Simplest sound route: the function that gives the day, because every caller goes through it; no caller has to be changed.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Opening a card reads the value once, and the refusal over the daily limit carries it as before. A copy or a JSON text of the result carries it too.

## 6. External surfaces

The same answers, sooner. No new route, no setting and no stored data.

## 7. Multi-machine posture

Each machine reads its own copy of the cards, as before. Nothing is sent and nothing stored differently.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

In the trial the time of a read no longer depends on how late in the day it is, and withdrawn cards cost next to nothing. One read on the running server is timed after the installation. On 25 December 2026, outside the test runner, with the real parts and a made-up board of 900 cards, 400 of them withdrawn: the count by day took 1,070 milliseconds before and 25 after, in the same run and with the same result.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats by itself.

## Evidence pointers

tests/unit/work-board-day-end.test.ts. On 25 December 2026, outside the test runner, with the real parts and a made-up board of 900 cards, 400 of them withdrawn: the count by day took 1,070 milliseconds before and 25 after, in the same run and with the same result.

## Seen before

- **Searched:** the route, the view of the board, the part that keeps the cards, the clean-up that runs every minute, open changes and changes not yet landed in the same files.
- **Found:** a write computes only its own card anew, so writes are not the cause. The board itself takes one to two milliseconds.
- **Differs:** an earlier change made finished cards leave the list by themselves. It is right, and it made this cost visible, because each of them is counted at every read.

## Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

An earlier run, before five sentences were corrected, gave one point, the first of these two.

- **Judgment Within Floors.** The daily limit for cards the agent opens was there before, the owner can raise it on the Work page, and it is not changed. This change only leaves out needless work around it.
- **Bug-Fix Evidence Bar.** The failure was measured on the running server, and it grew as the cause predicts: a few minutes and many withdrawn cards later the same read took about three times as long. The repair is measured with the real parts and a made-up board, and the red run on the old code shows the cause itself: many thousand date formatters for one read. The last step, one timed read on the running server, is only possible after the installation. The conclusion says so and does not claim it.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the order, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The search loop is the same word for word; only its place is new.
2. Of the callers on the board only the opening of a card by the agent reads the end of the day, once and with at most 100 steps, as before. All others take the day; the hundreds of other searches are gone.
3. The value is counted in a copy and in a JSON text, as before, and nobody writes to it.
