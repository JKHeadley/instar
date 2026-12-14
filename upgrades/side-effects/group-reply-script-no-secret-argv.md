# Side-Effects Review — Group: the reply script keeps its credentials and message text out of process arguments

**Version / slug:** `group-reply-script-no-secret-argv`

**Change class:** correction — corrects: observed: on 14 Dec 2026 the telegram reply script put the bearer token, the origin credential and the message JSON into curl arguments, where any same-user process listing can read them — surface: the telegram reply relay script and its inline fallback

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The telegram reply script template sends its headers on standard input and its body on a separate pipe, so the bearer token, the origin credential and the message text no longer appear in curl arguments, and a header value with a line break is refused as not sent; the inline fallback in the migrator sends its body on standard input with tracing off and exported credentials unset | reply-script-no-secret-argv.md | its changed test files with the capped linked selection, inside the group screen on the Studio; the full linked suite is owed to its own full run |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** composed on main after group 58 landed (pull request 4715); main has the same tree as the group 58 head the screen ran on, and the two share no file.
- **Before READY:** the Studio ran the composed tree on the capped selection of 471 files: unit 17486 of 17489 with 3 pending, integration 176 of 176, end-to-end 296 of 297 with 1 pending, none failed; a non-author matched every report path to the manifest exactly, none missing or extra. The full linked suite of 2694 files is owed to the full run before install.
- **Screen annotations:** that screen started while the Studio memory gate printed CLOSED on its zero-swap line with every real reading inside its limits; the gate edit used then was found able to pass on a failed swap listing and was withdrawn; the receipt names its machine as mini although it ran on the Studio. The exact path match above is why the receipt counts.

## Self-action
unbounded-self-action: none; none added: the script sends the same requests to the same endpoints with the same retry and timeout rules; the only new branch refuses a header value containing a line break.

## Signal vs authority
No authority added: the line-break refusal guards the request format only, and every status branch and delivery id is unchanged.

## Multi-machine posture
Machine-local by design: the script runs on the machine that holds the session and its credentials; each machine gets the new template on its next update, and installed copies are backed up and replaced by the migration.

## Rollback cost
Revert the commit as a release: the migrator then treats the new installed copy as unknown and writes a .new candidate instead of overwriting it, so restoring the old script means copying each replaced copy back from the backup the migration wrote under .instar/backups/ (hash checked, mode restored). That restore reopens the argv exposure. Before any install the car needs its full run and one live delivery proof on the demo group.

## Seen before

- **Searched:** the reply script history, the migrator's reply-script fallback, and the agent lessons on secrets in shell
- **Found:** 7 Dec 2026, a captured secret-resolver stream leaked a token in a shell session, and 27 Nov 2026, a vault unlock echoed a password given on a command line
- **Differs:** those were agent shell habits; this is the shipped reply script itself putting credentials into argv

## Second-pass review

**Reviewer:** Scaling (non-author), 14 Dec 2026. CONCUR on the revised group record. The two transports are accurately distinguished. Rollback requires the backups and reopens exposure. Only the group record and trace changed in the revision. Static review only, with full verification and the scoped demo delivery still required before install.
