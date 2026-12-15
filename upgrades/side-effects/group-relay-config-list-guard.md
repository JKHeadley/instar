# Side-Effects Review — Group: the reply script reads its port again when the messaging config is a list and refuses to send when it cannot

**Version / slug:** `group-relay-config-list-guard`

**Change class:** correction — corrects: observed: on 14 Dec 2026 the reply script from pull request 4716 lost its port on a list messaging config and every post from a session without a port in its environment failed, named in its own record — surface: reply script

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The reply script reads the configured port and agent id when the messaging config is a list, and refuses before any request when no port is known instead of sending to port 4040; installs that took the earlier change are rewritten on update | relay-config-list-guard.md | the relay fix screened alone on the Mini on main |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main, alone, ahead of the groups stacked on the group that failed, because every install waits on it
- **Before READY:** the relay fix screened alone on the Mini on main, with the live post on the shipping script bytes

## Self-action
unbounded-self-action: none; the reply script runs once per post and adds no retry.

## Signal vs authority
No authority added: the reply script now refuses rather than sending to a guessed port.

## Multi-machine posture
Each machine gets the change with its next update; the update path rewrites the installed reply script, including copies that took the earlier reply-script change.

## Rollback cost
Revert the commit; do not let installed copies fall back to the earlier reply-script change, which breaks the relay on list configs, so roll the script back to the bytes before it instead. Merging needs no restart; installing rewrites the reply script through the update path. No migration beyond that rewrite.

## Seen before

- **Searched:** the member record and the reply script history on main
- **Found:** 14 Dec 2026: the reply script from pull request 4716 lost its port on a list config
- **Differs:** this closes that one gap and adds a refusal when no port is known

## Second-pass review

**Reviewer:** Small Failures, independent non-author of the group record: read the group 65 relay-alone record lines against member b4826e16 and its own record relay-config-list-guard; the group lines say what the member does and no more; CONCUR.
