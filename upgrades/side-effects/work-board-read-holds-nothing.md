# Reading the Work Board no longer holds the server for seconds: side effects

**Change class:** correction — corrects: observed: one read of the Work Board took 0.45 to 0.89 seconds and later 2.3 and 2.6 seconds, and it was the longest span in 10 freezes of a server within half an hour (25 December 2026) — surface: GET /work-board, GET /mobile/work-board and the Needs-you list

Tier 1. Runtime file: src/core/WorkBoardRuntime.ts. Test file: tests/unit/work-board-day-end.test.ts.

- **Harm removed.** On 25 December 2026 one read of the Work Board took 0.45 to 0.89 seconds, and a few minutes later, with more withdrawn cards, 2.3 and 2.6 seconds. During that time the whole server answers nobody. It was the longest span in 10 freezes within half an hour. It grows with every card the agent withdraws and does not go away by itself.
- **Smallest change.** The end of a day is worked out only when somebody reads it.
- **Left out on purpose.** The day and its end, the count of withdrawn cards by day, the daily limit and its refusal, the board itself, and what is stored.
- **Over-block and under-block.** None. Nothing is refused that was not refused before.
- **Failure.** If a time zone is not known, day and end fall back to world time, as before.
- **Does the server wait?** Less than before: the count no longer holds the server for each withdrawn card.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own copy of the cards, as before. Nothing is sent and nothing stored differently.
- **External surfaces.** The same answers, sooner. No new route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the route, the view of the board, the part that keeps the cards, the clean-up that runs every minute, open changes and changes not yet landed in the same files.
- **Found:** a write computes only its own card anew, so writes are not the cause. The board itself takes one to two milliseconds.
- **Differs:** an earlier change made finished cards leave the list by themselves. It is right, and it made this cost visible, because each of them is counted at every read.

## Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

An earlier run, before five sentences were corrected, gave one point, the first of these two.

- **Judgment Within Floors.** The daily limit for cards the agent opens was there before, the owner can raise it on the Work page, and it is not changed. This change only leaves out needless work around it.
- **Bug-Fix Evidence Bar.** The failure was measured on the running server, and it grew as the cause predicts: a few minutes and many withdrawn cards later the same read took about three times as long. The repair is measured with the real parts and a made-up board, and the red run on the old code shows the cause itself: many thousand date formatters for one read. The last step, one timed read on the running server, is only possible after the installation. The conclusion says so and does not claim it.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.
