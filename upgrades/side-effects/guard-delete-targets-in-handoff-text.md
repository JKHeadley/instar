# Side-Effects Review — one exact delete at the start of a command line is no longer read as a whole-disk delete

**Version / slug:** `guard-delete-targets-in-handoff-text`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Identity and Security Levels (non-author; held the earlier versions, then the data-volume home spelling on r1; CONCUR on r2 483e9875)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the dangerous-command guard refused an exact delete of one cache folder under the home folder (3.19 GB, on a disk below its admission line) as a whole-disk delete, because awk ran in a later, separate command on the same line — surface: the shipped dangerous-command guard (template, init and the always-overwrite migrator, through the shared anchor check)

## Summary of the change

When something on a command line runs text (an interpreter, a shell, sudo, ssh, awk, xargs), the guard keeps the whole command text under the plain match: the hand-off raw fallback. The plain root delete rule matches every absolute path at any depth. A ruled cleanup delete written first on the line, followed by a separate reporting pipeline using awk, was therefore refused.

One exception is added, beside the existing tail trim, which already lets a final literal cleanup after a complete outer heredoc leave the raw fallback. All of these must hold:
- the input is readable;
- it starts with exactly `rm -rf `, then one literal absolute path made only of letters, digits and `- _ . + @ /`, then optional spaces, then `;`, `&&` or a newline;
- the path passes the new `deep_exact` check.

`deep_exact` refuses the exception unless the path has at least two parts and no `.` or `..` part. The parsed reading (`target_kind`) must also put it below the root, every top-level folder, every home and every volume, both as written and lowercased. The macOS file system the agents run on ignores letter case, so a whole home or volume spelled in another case is still that place. Then, lowercased and normalized, the path must not be:
- the home or any ancestor of it;
- `/users/<x>`, `/volumes/<x>`, `/home/<x>`, `/mnt/<x>` or `/media/<x>`;
- `/system/volumes/data` or anything under it: the data volume holds the same homes under a second spelling (`/System/Volumes/Data/Users/<x>`), so its whole subtree keeps the raw fallback.

Only then is that leading command left out of the raw fallback. The parsed reading (`rm_hits` over LIVE) has already judged it, as it does when nothing on the line runs text. The entire remainder of the input keeps the raw fallback, unchanged.

There is no shared pool. The exception is bound to its own source field and to the span at the start of that field. A second command field of the same record, or any later command on the same line naming the same path (under ssh, sudo, bash -c, or another plain delete), is judged as before.

Unchanged:
- every other rule, the home and current-folder rules, interpreter code, heredocs, wrappers, remote commands, pipelines and unreadable input;
- the stated limitation, kept on purpose: quoted text that names the root delete, written to a file on a line that also runs an interpreter. Syntax cannot tell that from text handed to the interpreter to run, so it stays refused. Such reports send their text from a file written outside the command.

The anchor check is one block shared by the three writers: `src/core/dangerousCommandAnchor.ts` (a raw template string), and verbatim inside `src/templates/hooks/dangerous-command-guard.sh`. Both get the identical edit; their added lines are identical.

## Decision-point inventory

What the hand-off raw fallback keeps from a readable input that starts with one exact deep delete.

## 1. Over-block

One false refusal removed: an exact deep delete written first on a line that also runs text.

## 2. Under-block

Only that leading command leaves the raw fallback, and only when its path is deep in any letter case. The parsed reading already allows it when nothing on the line runs text. Whatever follows the terminator keeps the plain match, including the same path again.

Stated plainly, and unchanged by this change: on main, a plain recursive delete of a whole home or volume spelled in another letter case, with nothing on the line that runs text, is judged by `target_kind` alone, which compares case-sensitively. The same holds for equivalent protected spellings such as the data volume's. This change does not widen that and does not close it; the reviewer ruled it a separate reviewed change.

## 3. Level-of-abstraction fit

The same shape and place as the existing tail trim. One small helper beside `target_kind`; no new parsing.

## 4. Signal vs authority compliance

The guard is the authority. One positively identified, positionally bound exemption; all other refusals unchanged.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

The tail trim runs first, then the head trim, on the same text. HANDOFF_TEXTS (the dd exception) receives the trimmed text, as LEGACY does. The refusal log and messages are unchanged.

## 6. External surfaces

What the shipped guard allows, for that one shape.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine gets it with its next update, through the migrator's always-overwrite of the built-in hook. No host guard is changed by hand.

## 8. Rollback cost

Revert the commit; the next update rewrites the hook.

## Migration parity

None needed beyond the existing path: built-in hooks are always overwritten on update, and init and the migrator both read the shared block.

## Unverified, stated plainly

The test suites run only in Turns' screen. Before that, the shared tables were run outside the test runner against the patched template guard: 228 cases, 0 mismatches. They cover always refused, refused at level 1 and now allowed, and each single-line case is also run as a tool-input record.
- New refused cases: the destructive interpreter controls; same-path controls within a line and across the command fields of one record; letter-case variants of a home, another account's home, a volume, a top-level folder and the macOS data volume; the data volume's Users folder, whole homes and a deep folder under it, in mixed case; a `.` part; and saved example 2.
- New allowed cases: saved example 1's shape (with the fixture home), a deep delete before `&& python3 -c`, and a deep path under the home spelled in lower case.
- Both saved examples were also run as written against the patched guard and main's guard. Example 1 passes only on the patched guard; example 2 is refused on both.
- The init and updated writers were not run outside the test runner; they read the same block.

## Seen before

- **Searched:** the guard's hand-off gate and its tail trim, `is_real`, `collect`, `target_kind`, `place` and the shared case tables on main 64311b97; the fail-closed guard record of 13 Dec 2026.
- **Found:** (searched 2026-12-16) the raw fallback already lets a final literal cleanup after a complete outer heredoc leave it; nothing did the same for a leading exact delete. `place` compares homes and volumes case-sensitively. The tables had no such case.
- **Differs:** a leading exact deep delete, judged deep in any letter case, leaves the raw fallback; nothing else changes.

## Conclusion

A ruled, exact cleanup delete written first runs as written; every other refusal stays as it was.
