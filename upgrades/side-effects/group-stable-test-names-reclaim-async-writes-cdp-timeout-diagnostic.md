# Side-Effects Review — Group: test case names stay stable across runs, the worktree reclaim runner stops blocking the server on disk flushes, and a browser command timeout says where it went

**Version / slug:** `group-stable-test-names-reclaim-async-writes-cdp-timeout-diagnostic`

**Change class:** correction — corrects: observed: three separate faults seen between 25 Nov and 16 Dec 2026: test case names that carried a private run path changed on every run, the live worktree-cleanup test failed five times when a cleanup stalled the server past its 1 s limit, and the real-Chrome passkey test failed seven times with a browser command timeout that named the method but omitted the destination, limit and elapsed time; the evidence is in the group record for the test names and in the member records for the other two — surface: unstable test case names in two test files, the worktree reclaim runner flushing on the server event loop, and a browser command timeout message without its target or timing

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Test case names in two test files no longer include a private temporary path, so the same case has the same name on every run | (this group record) | the three members as one union on the Mini on main after group F landed, with the changed tests, the importers of the changed reclaim and Chrome CDP source files, every test that imports ChromeCdpReloginBrowser, the fixed-wait ratchet and the standing static list |
| The server-side worktree reclaim runner now flushes files asynchronously; the live test still requires less than one second of event-loop delay | reclaim-async-durable-writes.md | the three members as one union on the Mini on main after group F landed, with the changed tests, the importers of the changed reclaim and Chrome CDP source files, every test that imports ChromeCdpReloginBrowser, the fixed-wait ratchet and the standing static list |
| The browser command timeout message already named the command; it now shows whether the command targeted the browser or an attached session, the time limit and the elapsed time, which improves diagnosis and does not fix the underlying timeout | cdp-timeout-diagnostic.md | the three members as one union on the Mini on main after group F landed, with the changed tests, the importers of the changed reclaim and Chrome CDP source files, every test that imports ChromeCdpReloginBrowser, the fixed-wait ratchet and the standing static list |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on main after group F landed; the members were reviewed and focused-screened on a0e317f7 (reclaim, CDP) and off main (test names) and compose without overlap with F or each other
- **Test-name member:** 979cd473 has no member record, so its evidence is here: the 10 path-traversal cases and the 12 embedding-cache cases keep the same inputs, expectations and assertions; only their labels change from a run-specific temporary path to fixed words, so a case has the same name on every run
- **Fixed-wait marker:** the first composed screen of this group failed the fixed-wait ratchet on one unmarked 1.5 s wait that models a slow fsync in the reclaim runner test; the author marked that line fixed-wait-ok with its reason and changed nothing else (the 1 s event-loop assertion, both fault durations, the baseline and the ratchet are unchanged); Increasing Throughput (non-author) concurred on that one-line change on 16 Dec 2026
- **Temp file ownership:** the first hooked commit of this group was refused by the destructive-operation lint on a direct temp removal in the reclaim runner; the author now creates the temp file with an exclusive open, marks it as created only after that open succeeds, and on failure removes only a temp this write created, through the guarded removal funnel; two tests cover an existing file at the temp name keeping its contents and a failure after creation removing the temp; write, sync, close and rename order and the refusal before spawn are unchanged; Increasing Throughput (non-author) concurred on 16 Dec 2026
- **Reviewers:** test names: authored by Increasing Throughput, reviewed by the group non-author; reclaim and CDP: Increasing Throughput (non-author) in each member record; the composition by an independent non-author of all three members

## Self-action
unbounded-self-action: none; none added: the test-name change only renames test cases, the reclaim change moves the same disk flush off the server event loop with the same exclusion and durability, and the diagnostic only adds detail to an existing timeout message

## Signal vs authority
No authority added: the test-name change touches tests only, the reclaim runner keeps its exclusion, durable intent and one-second live limit, and the timeout diagnostic changes only the text of an error that was already raised.

## Multi-machine posture
Each machine gets the changes with its next update. Reclaim runs on the machine that owns the worktree; the diagnostic is per browser session; test names have no runtime effect.

## Rollback cost
Revert the commit: test case names again include the run path, the reclaim runner again flushes on the server event loop, and the browser timeout again reports only the command name.

## Seen before

- **Searched:** each member record, the worktree reclaim runner and its live test, the Chrome CDP relogin browser and its timeout path, the test files whose case names carried a temporary path, plus the main history of the touched files
- **Found:** 25 Nov to 16 Dec 2026: five live reclaim stalls of 1.06 s to 4.5 s (one on #4737), seven bare setAutoAttach timeouts on the real-Chrome passkey test (one on #4737), and case names that differed per run so a failed case could not be matched across runs
- **Differs:** each change is in its own member: names fixed in the test files, the flush made asynchronous (CPU starvation can still delay the event loop), and the timeout message given its destination (browser or attached session), limit and elapsed time without fixing the timeout itself; no member changes a limit or skips a test

## Second-pass review

**Reviewer:** Jobs and Projects (independent non-author of all three members), 16 Dec 2026: CONCUR on the g73t code tree b463eabe composed on group F. All 13 files match their members exactly, with no overlap with F or one another. The 10 traversal and 12 embedding cases keep the same inputs, expectations and assertions under stable labels. The reclaim writes and the browser timeout diagnostic compose independently. Static review; it ran no tests and does not certify the later screen or type check.
