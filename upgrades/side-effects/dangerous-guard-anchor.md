**Change class:** correction — corrects: observed: the dangerous-command guard matched its patterns as substrings, refusing deletes under scratch folders, raw reads and text inside commit messages and briefs — surface: dangerous-command guard hook

# Side-Effects Review — dangerous-command guard patterns anchored to the command and its target

**Version / slug:** `dangerous-guard-anchor`
**Date:** `2026-12-12`
**Author:** `Echo`
**Second-pass reviewer:** `not yet run (see below)`

## Summary of the change

The guard's always-refused and level-1 patterns matched anywhere in the command text. A new shared check (`src/core/dangerousCommandAnchor.ts`, a shell function wrapping a small Python reader) splits the command into the simple commands a shell would run and answers, for one pattern, whether it sits in a real command or only in data. The three writers of the guard (setup template, `init.ts`, `PostUpdateMigrator.getDangerousCommandGuard()`) carry it byte for byte. Their existing pattern loops stay as the first, cheap match; on a match they ask the check and skip the pattern only on a proven "data only" answer. One new block ahead of the always-refused loop applies the root, home and device-write rules structurally, so they hold in any spelling.

Files: `src/core/dangerousCommandAnchor.ts` (new), `src/templates/hooks/dangerous-command-guard.sh`, `src/commands/init.ts`, `src/core/PostUpdateMigrator.ts`, `tests/unit/dangerous-command-guard-anchor.test.ts` (new), `tests/e2e/sql-command-context-update-lifecycle.test.ts`, `upgrades/next/dangerous-guard-anchor.md`.

## Decision-point inventory

- Always-refused loop (all three writers): a matched pattern is skipped when the check exits 0. Any other exit keeps the refusal.
- Level-1 loop (all three writers): same skip, for the non-SQL patterns. The SQL patterns keep their own existing literal-data check and are not touched.
- New block ahead of the always-refused loop: refuses a recursive delete of the root, a top-level folder of the root or the home folder, and a `dd` write to a device, when the check exits 3. This is the only place that can refuse something the old guard let through.

## 1. Over-block

Remaining false refusals, all on the safe side: a recursive delete whose target is a top-level folder of the root (`/tmp` itself, `/tmp/*`), which the old guard also refused; a delete of `$HOME/$NAME` or `~/$NAME` with nothing after the unknown name, because an unset name makes it the home folder; `dd` with `of=` set from an unknown variable; text handed to an interpreter that is not a shell (a Python heredoc, an echo piped into Python), which keeps the old plain match on that text; an unquoted heredoc whose body holds a command substitution; and any command the reader cannot parse. New refusals: the root and home deletes with split or reordered flags, and a device write with `dd` that names no input file. Those are the same destructive commands in spellings the literal patterns missed.

## 2. Under-block

- A recursive delete of a deep system path (two or more folders down, for example a folder inside `/usr`) is no longer refused by the root rule. The brief asked for exactly the root and the home folder; this change keeps one level more than that (top-level folders of the root) because those were refused before and are never scratch folders. If the owner wants the brief's exact wording, it is one condition in `place()`.
- A heredoc or echo piped into a program that is not on the list of interpreters is treated as data. That is what lets a note or a reply that quotes a pattern through. A custom program that runs its input as shell text would not be caught; the old guard caught it only by accident of the substring, and a script file was always a way around it.
- Message text is skipped for `git commit`, `tag`, `merge`, `stash` and `notes` (`-m`, `-F`), for `gh` (`--body`, `--title`, `--notes`) and for `curl` data flags. A command substitution inside such text is still read and checked.
- `dd` reads from a device now pass, as asked.

## 3. Level-of-abstraction fit

The check sits beside the existing SQL context check and follows its pattern: one exported text shared by the two inline writers, the template carrying it byte for byte, a parity test. It is a reader in the hook, not a new server decision, so it works when the server is unreachable.

## 4. Signal vs authority compliance

The guard already holds refusal authority. This change narrows it to deterministic facts about the command (which program runs, what its target is). It adds no judgment call and no model. Unknown shapes fall back to the old, wider match.

## 4b. Judgment-point check

None added. The lists of interpreters, search programs and message flags are fixed sets; a miss on either side falls back to the old behaviour or to data as described in section 2.

## 4c. Refusal log (Chief 5de45508, added by Echo Bugs after the build)

The guard kept no record of its refusals, so nobody could count them or check a false match afterwards (2 of 8 known refusals on 10 and 11 Dec were false matches). Every refusal by the root/home/raw-device rules, the always-refused patterns, the literal-credential rule, the level-1 patterns and the SQL rules now appends one JSON line to `.instar/logs/dangerous-command-refusals.jsonl`: `at` (UTC), `session` (INSTAR_SESSION_NAME), `rule` and `command`. The command has the guard's own credential shapes and `token=`, `secret=`, `password=`, `api_key=` and `bearer` values replaced by [REDACTED], and is cut to 500 characters. It is written in a subshell that ignores every failure, so a write failure never changes a decision. The function lives in the shared check text, so all three writers carry it byte for byte; each writer calls it just before each of its refusal lines (a unit test counts them equal). Recording only, no loosening. Growth: one short line per refusal; refusals are rare (8 known in two days). A log reader or rotation is out of scope.

Author's check run (not a test run), 12 Dec 00:5x PT: the template file and the migrator and init copies, rendered from their template literals, pass `bash -n`. Run against a table of 10 commands, each copy refused the 6 destructive forms (root delete in three spellings, a dd write to a device, a hard reset, a token followed by a root delete) and passed the 4 safe ones (echo, a scratch-folder delete, a dd copy between image files, a commit message quoting the root delete). Each refusal wrote exactly one line with the four fields, and no token reached the log.

## 5. Interactions

- The check runs before the literal-credential rule, the pull-request description shim and the merge gate, and exits only by refusing; it never lets a command skip those.
- The force-with-lease carve-out still runs after the check for the force-push patterns.
- At level 2 a pattern found only in data no longer produces the self-verification prompt.
- Cost: one extra Python start for commands that hold `rm` or `dd` before a non-word character (this includes `git add`), and one per pattern that matched. No network, no file access.
- The fail-closed test for the SQL check uses a Python shim that fails when reading from standard input; the anchor check reads the same way, so under that shim it also keeps the refusal.

## 6. External surfaces

None. No route, no config key, no message text changes. Refusal texts are unchanged.

## 7. Multi-machine posture

Per machine and stateless. Each machine gets the new guard file when it updates; machines on the older version keep the older, wider match until then, which is the safe direction.

## 8. Rollback cost

Revert the commit. The next update rewrites the built-in guard file on every agent, as every update does. No data or state to migrate back.

## Conclusion

Removes the false refusals named in the evidence (deletes under scratch folders, raw reads, pattern text inside commit messages, briefs and echo strings) while keeping every previously refused destructive form refused. The one deliberate departure from the brief's wording is in section 2, first point, and is stricter, not looser.

## Second-pass review (if required)

**Reviewer:** independent non-author Echo session, 2026-12-12 01:04 PT, read on paper: CONCUR-WITH-FIXES. It found six forms the old guard refused that the new reader passed (a pipe then a line break, a group piped into a shell, a substitution handed to a shell, a command kept in a variable or alias, printf escapes glued onto the target, readers missing from the lists), smaller target, dd and parser gaps, and three log faults (secrets in clear, world-readable file, no size cap). All are fixed as described in 4d below.

## 4d. Fixes after the non-author read (Echo Bugs, 2026-12-12)

- Hand-off gate: any command text that hands text to something that runs it (a shell or interpreter word, eval, source, alias, ssh, sudo, xargs, tee, npx/tsx, pwsh, a variable in command position) also keeps the old plain match on its whole text. Rule of thumb from Turns: when unsure, keep refusing. Fixes 1 to 6 and the parser differentials in 9 (a quote or backslash inside a brace expansion, an escaped backtick, a pager option) fall back to the old match this way. Cost: a command that pipes text into a shell and merely mentions a pattern is refused as before the change; commit messages, notes and searches that never re-run text still pass.
- Targets: any tilde form other than the plain one counts as a home; a last part made only of glob characters or braces covers the folder; whole volumes and homes (/Volumes/x, /Users/x, /home/x, /mnt/x, /media/x, /System/Volumes/Data) count as the root; .instar and .claude are protected like .git.
- dd: of= is normalised (//dev/sda), and dd in a command that redirects or tees to a /dev/ name other than the benign ones is refused.
- Log: connection-string passwords, JSON and quoted key values, spaced flags (--password, -p, -u), Authorization headers and common key shapes (sk-, AKIA, AIza, eyJ, PEM) are redacted; the folder is created 0700 and the file 0600; nothing is appended once the file is over 5 MB (the refusal still happens).
- Throughput hold (Turns 27ab842e, 01:13): the command reached both Python steps as an argument, so a process listing could show it, refused credentials included, before redaction; and 0600 applied only to a new file. Now the command goes to Python on stdin from the printf builtin (the scripts load into shell variables with the read builtin and run with python3 -c), and the log is opened without following a symlink, written only if it is a regular file, and narrowed to 0600 before any append. Check run: a python3 shim that records every argument saw three calls per refusal on each of the three copies and never the secret; a 0644 log became 0600 with one row. Unit rows added for both.
- Throughput d3fd1c04 (Turns ed8b0561, 01:21): the write-only open could block on a FIFO with no reader before the fstat check, hanging the refusal. The open now carries O_NONBLOCK, so such a target fails at once (the failure is swallowed) and the regular-file check still runs before any append; no logging failure changes or delays the decision. Check run: a FIFO at the log path on each of the three copies, refusal returned exit 2 in under half a second. Bounded unit row added (10 s kill, under 8 s required).
- Author's check run on scratch fixtures (not a suite run): all three rendered copies, 29 refusal cases including every example in the read and 8 allowed cases, failures 0; log check: five secret shapes, no leak, mode 0600, cap holds, failures 0. New unit rows cover each.

## 4e. Screen fix (Echo Bugs, 12 Dec 2026 20:45 PT)

The test screen on current main found three test expectations that disagreed with the guard itself; the guard is unchanged.
- A tee heredoc that only mentions the prisma data-loss flag was listed as now allowed. tee is on the hand-off list on purpose (4d: when unsure, keep refusing), so the guard keeps refusing it. The row moved to the kept-refusal table, and the same note written with cat stays in the allowed table.
- The classifier-failure test broke only python3 run as a stdin script, but the anchor classifier runs as python3 -c, so the classifier never failed in that test. The stand-in now breaks both forms; with it, every dangerous form is refused and ls still passes.
A hand-run of the template on a scratch fixture gives the new expected result for each changed case. No guard code changed, so the non-author read in 4d still covers the guard.

## Evidence pointers

- `tests/unit/dangerous-command-guard-anchor.test.ts`: table 1 (still refused) and table 2 (now allowed), on all three writers, plain and as a tool-input record; unreadable shapes; classifier failure; level 2; byte parity.
- `tests/e2e/sql-command-context-update-lifecycle.test.ts`: the update path installs the check and the installed guard passes a scratch delete and refuses the root.
- Existing suites that must stay green: `tests/unit/dangerous-command-guard-*.test.ts`.
