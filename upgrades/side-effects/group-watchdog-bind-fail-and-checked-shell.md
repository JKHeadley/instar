# Side-Effects Review — Group: the watchdog checks every agent after a handled bind failure; a shell helper whose failed checks stop the script

**Version / slug:** `group-watchdog-bind-fail-and-checked-shell`

**Change class:** correction — corrects: observed: on 14 Dec 2026 the first watchdog run after a boot left every later agent unchecked when one agent's lifeline was up before its server answered, and seven reviewed shell checks in agent scripts failed without stopping — surface: the watchdog's per-cycle agent checks; a new scripts/lib/checked.sh helper that nothing in the product calls yet

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The watchdog's bind-failure handler returns success after it has handled the failure, so a quiet-mode run no longer ends at the first agent whose lifeline is up before its server answers; later agents in the same run get their checks | watchdog-bind-fail-continues.md | its test file and the six other watchdog tests on the Mini publisher node, inside the composed screen; type check passed |
| A new sourced shell helper, scripts/lib/checked.sh: an existence check where only ENOENT means absent, exact 64-hex hash checks, and a stop with a non-zero exit on every other error. A direct Bash call stops the calling script on a check error. In a subshell, only the subshell exits. Nothing in the product calls it yet | checked-shell-helper.md | its test file on the Mini publisher node, inside the composed screen; type check passed |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Shared files:** the two members share no file.
- **Base:** both members are re-cut on main 5f60ee71, each with a patch-id equal to its reviewed head.
- **Before READY:** the Mini publisher node ran the composed tree: unit 15783 of 15786 with 3 pending, integration 107 of 107, end-to-end 16 of 16, none failed, type check and lint chain passed; the Laptop ran the 31 ratchet tests as their own command, 279 of 279.

## Self-action
unbounded-self-action: none; none added: the watchdog runs the same heal, counter and escalation steps on the same schedule, now for every agent in the cycle; the shell helper acts only when a script sources it and calls it.

## Signal vs authority
The watchdog change alters only one function's exit status; it decides nothing new. The helper decides only whether a calling script may continue after a file check, and grants nothing.

## Multi-machine posture
Each machine gets the watchdog template and the helper file with its next update; nothing is shared or synced between machines, and installed copies are not edited by hand.

## Rollback cost
Revert the commit: the next update restores the old watchdog line, and the helper file goes away with nothing depending on it.

## Seen before

- **Searched:** the watchdog's earlier records and history on main; scripts/lib and src/templates/scripts for an existing shell check helper
- **Found:** 9 Dec 2026, pull request 4489 made this watchdog handler reachable on a failed probe; 14 Dec 2026, an install kit's own existence check stopped only inside its sub-shell
- **Differs:** the watchdog handler now returns success after handling; the helper decides by return code. A direct Bash call stops the calling script on a check error. In a subshell, only the subshell exits.

## Second-pass review

**Reviewer:** Scaling (non-author), 14 Dec 2026. CONCUR on group 58. All five corrections accurately describe the limits of direct Bash calls and subshell exits. The change class, rollback, self-action, machine scope and prior examples agree with the members. Only four records and trace metadata differ from the tree under test. Static review only.
