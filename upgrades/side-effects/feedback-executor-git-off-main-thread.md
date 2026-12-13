# Side effects: feedback executor git off the main thread (stall car 14)

Stall audit patch 16 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), one non-author review on file (REVIEW-16-12-10: land as is). Patches 19, 21 and 22 were considered for this car and dropped (see the car README).

## Summary
The executor runs inside the server process. `firstReleaseContaining` ran `git ls-remote --tags origin` synchronously with a 60 s timeout, once per merged, unreleased attempt, back to back in one hourly tick: N network round trips of about 1-8 s each (up to 60 s each on a bad network) with the server frozen, which stalls lease renewals, health checks and message delivery. `DepsCache.ensure` ran three synchronous `git show` reads of lockfiles (several MB) on every attempt before its ready-cache check. Both are now awaited.

## Over-block
None.

## Under-block
One release-tag listing is reused for 60 s across the attempts checked in one tick, so a tag pushed inside that minute is seen on the next hourly tick instead. A dependency cache already confirmed ready for a base commit is reused in-process instead of re-reading its lockfiles.

## Fit
`src/feedback-factory/execute/executorPorts.ts` (new `readGitWithoutBlocking`, through `SafeGitExecutor.readStream`) and `depsCache.ts`.

## Self-action
One kill: `readGitWithoutBlocking` sends SIGKILL to the git child it started itself when that read passes its timeout, the same timeout kill the synchronous path already had. No refresh, spawn of sessions, retry or notify call is added; the hourly merged-attempt check and its retries are unchanged.

## Signal and authority
No new authority or config.

## Data and state
Reads only.

## Rollback
Revert this commit.

## Self-action

unbounded-self-action: n/a. one SIGKILL of its own timed-out git child per call; bounded by the call, no retry loop

## Screen

Mini focused screen mstall14 run-428 (Turns): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 0154a273, harm-only, one round: "CONCUR — I found no named real harm: the async lookup only kills its own timed-out git child, returns an indeterminate result on failure, and retries later; the ready-cache shortcut still checks that the cache marker exists."
