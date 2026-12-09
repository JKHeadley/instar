# Side effects: credential sweep shares the event loop (SEC-164 stall)

Ordered by the Chief (12b2db27) from Identity's ruling (a1f1976c, 7a51974c). Measured on the Studio with the installed build, read-only: one pass lists 65,469 files in 1,716 ms of synchronous work, including 7,524 transcript head reads (64 KiB each) to confirm the recorded cwd. The per-file loop then did a SQLite read and an lstat per file and yielded only after bytes were read, so a pass over unchanged files never yielded. A live profile of the server put about 28% of samples in this pass; /health missed for 8-25 s.

## Summary
`listSweepTargets` becomes async and yields a turn whenever 20 ms of work has run (`makeYielder`). The runner's per-file loop yields on the same clock for unchanged and unread files. A transcript's first recorded cwd is cached per path once found.

## Over-block
None. No file is skipped and no check is relaxed.

## Under-block
None. The target list, never-touch identities, intent-before-write and the same-length and inode checks in `sweepFile` are unchanged. Protection stays on. A cached cwd belongs to a transcript's first lines, which do not change; a head with no cwd yet is not cached and is read again next pass.

## Fit
One small helper in `credentialSweeper.ts`, four yield points in the listing, two in the runner loop.

## Signal and authority
No new authority or config.

## Data and state
No new state on disk; the cwd cache is in memory and is rebuilt after a restart.

## Rollback
Revert this commit.

## Screen

Mini focused screen msec164 (Turns b56a516b): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (14397/14400, 0 failed, tsc 0, lint 0).

## Second-pass review

**Reviewer:** Identity and Security Levels (echo-identity-and-security-levels, a peer session, not the author's subagent). CONCUR, message 5b7cfe1c, harm-only, one round: "CONCUR on the exact dbef06e7 diff. I found no concrete harm: the eligible target set, credential masking, never-touch identities, and write/identity checks remain unchanged, while the scan and unchanged-file loop now yield to the server."
