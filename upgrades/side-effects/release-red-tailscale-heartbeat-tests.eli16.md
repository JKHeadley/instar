# Two tests that failed only because the test machine was busy (plain-English overview)

**Change class:** correction — corrects: observed: the Studio main run 72e8179e on release 64311b97 (16 Dec 2026, 46 min 38 s) failed on two tests: recommended-services-tailscale-recipe.test.ts:82 read its first freshly written fixture program as timeout (killed at 10 s; expected ok; no solo run saved), and resume-heartbeat-health-concurrency.test.ts:139 counted 22 of 25 archive partitions because the 1.2 s probe deadline cut the scan (the failing case took 1207 ms; two saved solo re-runs passed in 145 and 34 ms) (Chief b1b67e3b) — surface: two test files only

The release check on the Studio failed on two tests. One of them passed twice when run alone; the other was not run alone.

One test writes a tiny stand-in for the Tailscale program and checks that the right copy answers. One run of a stand-in hit the program's 10-second limit; which one, and why, was not recorded. The first run of a newly written program can be slow on a Mac, which is the likely cause. In that one test, each stand-in now runs once first, both sharing one time budget, with a check that each answered correctly, before the timed check. This happens only when the test limit is at least the normal 120 seconds; under any shorter limit the warm-up is skipped and the timed check runs as before. The product's limit is unchanged. Why the first run was slow is not proven.

The other test checks that a background scan never freezes the server. It also counted that the scan read every folder, but the scan has a short time limit and on a busy machine it stopped at 22 of 25. The test now watches the scan itself. If it finished, it must have read all 25 folders. If the time limit stopped it, the test repeats the scan with no limit and checks all 25 there. Either way, the server must stay responsive, and later checks must reuse the remembered answer.

## Seen before

- **Searched:** "resume-heartbeat-health-concurrency", "tailscale-recipe", "expected 20 to be 25" and "probe deadline" in failure records, retried-file lists and merged changes (16 Dec 2026).
- **Found:** the heartbeat test failed the same way on 12 Dec 2026 (20 of 25), and #4657 gave its scan more time; #4452 (9 Dec 2026) removed an earlier 250 ms bound in the same test. None found for the Tailscale test.
- **Differs:** the heartbeat test no longer races the clock at all: it checks the full scan whenever the scan was not stopped by its own time limit, and repeats it without a limit when it was. The Tailscale test runs its stand-ins once before the timed check, under one shared budget.
