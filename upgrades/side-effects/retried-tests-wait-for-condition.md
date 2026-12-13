# Side-Effects Review — four tests that lost a fixed wait under load now wait for the condition

**Version / slug:** `retried-tests-wait-for-condition`

**Change class:** correction — corrects: observed: in the last ten Studio main checks (11 Dec 23:14 PT to 12 Dec 03:41 PT) five of seven green checks needed a retry and each retried test lost a fixed deadline or a race only under load — surface: four test files wait for the condition instead of a fixed time

## Summary of the change

Test files only; no src file changes. Each file had one retry in a loaded Studio main check and passed alone.

- `tests/unit/headless-prompt-off-argv.test.ts` ("tmux server could not be proven clean"): each call to the test's fake tmux script had a fixed 500 ms limit, and a slow `/bin/sh` start under load read as "no server". The success checks now get a 30 s upper bound and return as soon as the fake answers; the "does not answer in time" test keeps 500 ms on purpose. The SessionManager case checks that the real check's `start-server` call is in the log instead of requiring it to be the first logged call (src's fixed 5 s default can kill the first fake call under load before it logs). Harm prevented: a false red that costs a full main-check retry.
- `tests/integration/mobile-slack-holder-proxy.test.ts` ("expected 504 to be 403"): the tests that hold the holder read open until `release()` had a 4.5 s holder limit, so a stall turned the expected 403 into a 504. They now get a 60 s limit (below the 120 s test timeout); the one slow-holder test that checks the 504 keeps 4.5 s. The revoke test waits for the fake holder to listen instead of sleeping 50 ms.
- `tests/e2e/phase4-multi-machine-coordination.test.ts` ("expected 'triggered' to be 'skipped'"): both machines ran real hourly and five-minute schedules, so a real tick could give the machine that should skip its own claim first. Both schedules are now yearly (1 January 00:00); every trigger in the file is manual. This reduces the risk to a run that crosses 1 January 00:00 local time; it does not remove it (no no-tick seam exists in the test harness). The cause is from reading the code, not reproduced.
- `tests/integration/telegram-origin-worker-recovery.test.ts` ("expected 409 to be 200"): the test sent its first reply the moment the store read ready after its restart, and under load that one call was held (409). It now retries ONLY that expected held answer (409 `telegram-origin-held`), in a bounded loop every 500 ms for up to 15 s (inside the 120 s test timeout); any other answer (a 500, a 401, a different 409) ends the loop at once and fails the 200 check, and a transport error (a rejected request) propagates at once as before. Each attempt carries its own text, and the second send must carry the accepted attempt's exact text, so a replay of an earlier held attempt cannot stand in for it; the send count is still exactly two. The exact cause of the gap is not traced; the wait does not depend on it. (Rounds 2 and 3, after two non-author HOLDs: the first form retried every non-200 status; the second, through vi.waitFor, still retried a rejected request.)
- `tests/unit/conversation-graph-suggestion-accept.test.ts` ("a submit that never returns still answers working inside the budget"; retried on the quiet anchor main check, 12 Dec 2026 06:22 PT): a 200 ms budget ran out during the `checking` step on the loaded machine, so the answer came back at step `checking` instead of `creating`. The budget is now 2,000 ms (the submit still never returns, so the test still proves a working answer inside the budget) and the elapsed bound 10 s.
- `tests/unit/deadlineExec.test.ts` ("stops the whole process group"; retried on the same anchor): after the timeout the test waited a fixed 4 s for the grandchild to die, but the kill is done by a separate watchdog process that took longer under load. The test now polls for the grandchild's death with a longer cap: `waitFor` still checks every 25 ms and returns the moment the grandchild is gone; its cap is now 20 s, inside a 30 s test timeout, so only a real failure waits.

## Fit
Same class rule already used by the feedback lifecycle and graph fixture fixes: wait for the condition, never a fixed time. Each new bound is generous and only caps a hang; each test that checks a timeout keeps its short limit.

## Self-action

unbounded-self-action: n/a. Test-only change; no src file, timer, retry or action is added.

## Seen before

Searched: fixed wait under load test | holder timeout 504 | tmux clean server timeout | job claim cron tick (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling the Chief ruling log (after a fingerprint-changing install ONE FULLY CLEAN main check is owed before any grant;…); 2026-12-10 merged (#4529) (fix(sessions): headless job prompts leave argv; spawns require a clean tmux server (CMT-1…); 2026-05-31 memory shipped_llm_ratelimit_bounded_wait_637.md (SHIPPED v1.3.179 (#638, gitHead-) — coherence-critical LLM guards WAIT (bounded) for a ra…); 2026-11-20 failure FAIL-mac-studio-lan-006 (resolved) (Reverted: Revert "fix: resolve 3 CI test failures (imessage rename + monitor grace period…)
Differs: #4529 added the clean tmux server check and its test with a fixed 500 ms bound per call; #4594 stretched the Slack holder deadline instead of removing it. This change makes four tests wait for the condition (the answer, the release, or a schedule that cannot fire mid-test) and adds no src change.

## Second-pass review

**Reviewer:** Scaling (echo-scaling-the-test-line), an independent session that wrote none of this change, 12 Dec 2026 04:31 PT: CONCUR on exact source tree 08053ce6 after two HOLDs on the Telegram retry: "The explicit bounded loop retries only 409 telegram-origin-held; rejected requests now propagate, and unexpected responses fail the 200 assertion. Two sends and accepted-attempt payload identity remain checked. The annual cron edge is accurately documented." Source read only; the Mini screen carries the behavioral evidence. Scaling then CONCURred on exact tree 568e333de2afd6cdc27a937633e498193de6f41a at 06:33 PT (the two fixed waits from the quiet anchor main check): the unresolved submit must still reach `creating` and return working under a bounded elapsed assertion, and deadlineExec keeps ETIMEDOUT and the grandchild-dead assertion, polling with a longer cap. The Mini screen carries the behavioural evidence.
