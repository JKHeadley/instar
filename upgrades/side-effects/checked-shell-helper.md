# Side-Effects Review — checked.sh: shell checks whose failure stops the script

**Version / slug:** `checked-shell-helper`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Identity and Security Levels (non-author)`

**Change class:** capability — ladder: not applicable: a new shell helper file and its tests, which nothing in the product calls, so there is no switch to stage, and agent scripts adopt it by choice

## Summary of the change

One new file, scripts/lib/checked.sh, sourced by bash scripts. Its decisions are return codes (chk_exists: 0 present, 1 definitely absent) and every error that is not a definite answer stops the calling script with "STOP: ..." on stderr and a non-zero exit. The functions must be called directly: inside `$(...)` a stop ends only the sub-shell, and nothing here tries to stop a caller from a child (kit-lint flags that use). The probe must finish and print exactly PRESENT or ENOENT; any other result stops. python3 is the file on PATH (`type -P`), never a shell function of that name. Hashes are taken in python3 without a pipe, must be 64 hex, and are assigned to the caller's variable and read back, so two failed hashes cannot compare equal and a read-only or reserved name stops.

**Why:** on 14 Dec 2026 seven reviewed shell checks in agent install and visit scripts failed without stopping: an unreadable in-flight marker read as "no run in flight", an inaccessible original recorded as "absent", an exit code turned into echoed text, and two failed hashes compared equal. A read-only count of the agent's handoff scripts found existence tests with no stop on 403 of 717 scripts changed that week (an upper bound). The cause stated by the kit's author: every hash went through one checked helper, but the decisions were made in the callers, and the tests exercised only the helper. So these tests drive caller code.

**Proportion:** Tier 1. One new script file, one new test file, no change to any existing file.

## Decision-point inventory

- chk_exists — add — ENOENT is the only "absent"; every other lstat error stops.
- chk_hash / chk_same_hash / chk_hash_is — add — a hash is exactly 64 hex or the script stops.
- chk_die — add — prints STOP and exits with the given status (chk_step passes the failed command's own status).

## 1. Over-block
None in the product: nothing calls the helper. A script that adopts it stops where it used to guess; that is the intent.
## 2. Under-block
The helper cannot fix a caller that does not use it, or one that calls it inside `$(...)` (a stop there ends only the sub-shell). chk_step checks a command's final exit status only: a shell function passed to it runs with errexit suppressed, so it must stop itself on its own inner failures.
## 3. Level-of-abstraction fit
A sourced shell library next to the other script helpers under scripts/lib, shipped in the package (package.json files includes scripts).
## 4. Signal vs authority compliance
- [x] No — it decides only whether a script may go on after a file check.
## 4b. Judgment-point check (Judgment Within Floors standard)
No judgment.
## 5. Interactions
None: new file, no callers.
## 6. External surfaces
None. It runs python3 locally for lstat and sha256.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface.
## 7. Multi-machine posture (Cross-Machine Coherence)
Every machine gets the same bytes with its next instar update; until then a script carries a copy pinned by its sha256.
## 8. Rollback cost
Low: delete the two files; nothing depends on them.

## Migration parity
No migration: a new file in the package; nothing installed is changed.

## Unverified, stated plainly
The EACCES cases are skipped when the tests run as root (root ignores folder permissions).

## Seen before

- **Searched:** scripts/lib and src/templates/scripts for an existing shell check helper; the agent's handoff kits for the same checks.
- **Found:** 2026-12-14, the install kit's own sbu-check v3 block (sbu_exists), which already tells ENOENT apart but stops only inside the sub-shell its callers run it in; none in the repo.
- **Differs:** this one decides by return code and is tested through caller code. A direct Bash call stops the calling script on a check error. In a subshell, only the subshell exits.

## Revision 1
The reader reproduced four harms on the first cut, all fixed: (1) any probe exit 1 read as absent, so a failing or shadowed python3 could report an existing file as absent: the probe must now exit 0 and print exactly PRESENT or ENOENT, and python3 is the PATH file, never a function; (2) chk_hash's own local names (out, rc) could capture the caller's variable and a read-only variable kept its stale value: internal names are reserved (__chk_), the name is checked, and the value is read back; chk_step now exits with the command's own status; (3) the sub-shell TERM backstop is removed (a parent ignoring TERM went on, and a stale PID could hit another process): direct calls are the contract; (4) tests now cover each of these and assert exact exit statuses.

## Conclusion
One shared helper that stops on any check it cannot answer, tested through the way callers use it.

## Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 14 Dec 2026: CONCUR on revision 1 for the documented direct bash caller contract. Verified the five added files and passed 23 isolated caller checks, including failing probes, hash assignment, exit status 7, and the stated function and child limits; no signal backstop remains. Did not run the unit or full suite (left to the screen).
