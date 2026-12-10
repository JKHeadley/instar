# Side effects: health check and server-start stall fixes (stall car 3)

Stall audit patches 29, 26, 27, 44, 45 and 47 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), each with one non-author review on file (REVIEW-29-26-27, REVIEW-44-45, REVIEW-46-47 for 47): all LAND AS IS; 26's silent-fallback marker fix is in the patch.

## Summary
`GET /health` stops running a 24-hour SQLite query on every call, and server start moves five measured holds (1 to 17 s each) off the main thread or out of the boot path.

## Over-block
None. No change refuses or hides anything it showed before.

## Under-block
Patch 29: a component that starts failing shows in `/health` up to 15 s later (the reading covers 24 hours; owner "ignore" choices still apply at once). Patch 26: until the async build finishes, the saved project map is the previous start's. Patch 45: the worktree detector now gets 15 s instead of 2 s, so on large agents it completes for the first time and may raise its one aggregated LOW attention item if worktrees sit outside agent homes. Patch 47: for the first minute after a start, rows past retention stay on disk (they can already be up to 6 h past it between runs).

## Fit
Each change stays at its call site: the health route closure, ProjectMapper, MaturationLadderService.refresh, setupServerLog (new 22-line `trimLogToTail` helper), AgentWorktreeDetector, and the AgentServer prune call.

## Signal and authority
Adds no blocking authority and no config. 45 may raise one existing LOW attention item that previously never ran to completion.

## Data and state
No records are deleted beyond what already was: 44 trims `server.log` to its last 1 MiB on the same 5 MB trigger as before, now starting on a line boundary; 47 delays the existing prune by one minute.

## Rollback
Revert this commit; the previous code paths return with no data to clean up.

## Self-action

unbounded-self-action: n/a. One-shot timers, not loops: the ledger prune first pass moves from the constructor to a single unref setTimeout 60 s after start (its existing periodic prune is unchanged), and the ladder refresh one-shot at 15 s now skips when the scorer already refreshed. Neither re-arms itself or triggers on its own output.

## Screen

Mini focused screen mstall3b on 2f06edee (Turns e4c3d2f8): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (14393/14396, tsc 0, lint 0).

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message af22e9db, harm-only, one round: "CONCUR on car 3 after the requested harm pass. The /health memo only makes the 24-hour reliability reading up to 15 seconds old; the worktree detector and project map are signal-only/previous-map fallbacks and cannot block server readiness; log trimming uses the existing 5 MB threshold and 1 MB retention behavior; the prune is only delayed one minute. I found no named data-loss, false-health, or server-left-down harm. (Reviewed on 30baa0ef; the only later change is the lint fix in ProjectMapper, which names the two project-map paths in variables before the same writes, as main does.)"
