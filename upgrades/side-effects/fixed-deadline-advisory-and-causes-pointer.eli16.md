# Flagging fixed time limits in tests, and pointing at the right file for a failure's cause (plain-English overview)

**Change class:** correction — corrects: observed: #4727 failed twice (15 Dec 2026) on fixed real-time deadlines in tests (a `timeout: 3000` on a hook child process, an elapsed bound of 5000 ms on a 5 s limit, measured 5020 ms) and #4732 failed on vi.waitFor's 1 s default, while the fixed-wait ratchet counts only fixed sleeps; and a withheld file-level cause in the failure summary pointed at the raw report copy, which never holds the cause because it comes from the lane reporter's causes sidecar that was not kept (Chief 40dc5c0f and a4311540) — surface: the fixed-wait test check and the raw-report keeping step of a red Local Verify run

Some tests give a piece of work a fixed number of seconds. On a busy machine the work takes a little longer and the test fails although nothing is broken, which costs a full re-run. A check already stops new fixed pauses in tests. It now also counts fixed time limits and names any test file that adds new ones. It only reports them: it never fails a run. Limits that grow with machine load are not counted.

Separately, when a failed run hides a failure's cause for safety, its note said the cause was in a copied report, but it was not there. The note now names the small file that does hold the cause, saying "if it was kept". The run tries to keep that file only after all the more important reports, and only if it is small and there is room.

## Seen before

- **Searched:** "fixed deadline", "timeout:", "waitFor" default, "fixed-wait", "raw report copy" and "causes.json" in recent failures, records and tests (16 Dec 2026).
- **Found:** #4727 failed twice and #4732 once on 15 Dec 2026 on fixed time limits in tests, each fixed by hand; the fixed-wait check (11 Dec 2026) stops new fixed pauses only; load-scaled waits came in #4476 (9 Dec 2026); the withheld-cause note was added in #4679 (13 Dec 2026) and pointed at the raw report copy.
- **Differs:** this is the first check that counts fixed time limits (it reports them, never fails), and the first time the withheld-cause note names the file that actually holds the cause.
