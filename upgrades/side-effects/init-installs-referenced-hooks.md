# Init installs every referenced hook

Fresh setup now writes pr-hand-lease-guard.js, doorway-scan-guard.js, scope-coherence-collector.js and scope-coherence-checkpoint.js, using the same generator content as the update path. Two of them are added to the shared hook-content lookup. The pull-request lease guard is dark and fail-open. The doorway scan guard only acts inside the doorway-scan job (it exits at once without that job's environment variable); inside that job it fails closed by design. So installing the files changes behaviour only for a doorway-scan job on a fresh agent, which is the intended design, and otherwise only stops the missing-file errors. The update path already overwrites these files, so existing agents see no change. Revert the commit to restore the earlier behaviour.

A new unit test runs a real init and checks that every hook script the settings reference exists. It fails on main (all four missing) and passes with the fix; the existing hook-installation test still passes.

## Second-pass review

**Reviewer:** independent fresh-context reviewer subagent (general-purpose), read the exact staged tree, 2026-11-29 10:07 PT
**Verdict:** concurs. It confirmed the four getters match what the update path writes, found no other hook that init references but does not install, and found the new test is not vacuous. Its one finding, a missing bump marker on the release note, is fixed in this change.
