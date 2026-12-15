# Side-Effects Review — Group: the guard stops flagging a heredoc cleanup, a topic message checks the registered session, one owner-screen answer per session, hooks keep the password off command lines, a test waits for a definite tmux answer, and a gh command with a substitution is refused

**Version / slug:** `group-guard-heredoc-registered-route-owner-dialog-hook-secrets-tmux-probe-gh-substitution`

**Change class:** correction — corrects: observed: on 13 to 15 Dec 2026 the guard flagged a heredoc cleanup and let a hidden word inside a gh substitution through, a topic message was routed on liveness alone, two waits answered one owner screen, the server password was readable in hook command lines, and a lifecycle test needed retries, each named in its own record — surface: the dangerous-command guard, topic routing, the account-owner screen answer, the session hooks and one lifecycle test

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The dangerous-command guard no longer flags removal of a scratch folder that follows a heredoc as a whole-disk deletion | guard-heredoc-cleanup.md | the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set |
| A topic message goes to the session registered for that topic only after the registered session record is checked, not on liveness alone | route-registered-consistency.md | the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set |
| Two readiness waits on one session no longer both answer its account-owner screen: the answer is serialized per session | owner-dialog-per-session.md | the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set |
| Session hooks keep the server password off command lines, so no local process listing can read it, with an end-to-end proof that the hooks still inject their context | hooks-no-secret-argv.md | the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set |
| The sentinel lifecycle test waits for a definite tmux answer instead of reading an empty probe as gone, so it stops needing a retry | tmux-probe-waits-for-a-definite-answer.md | the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set |
| Any command containing the word gh plus a command substitution, backtick or process substitution is refused before any early exit, and the advice text points to the configured sign-in or the private secret resolver | guard-gh-substitution-refused.md | the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** stacked on the published group C head, by the Chief of Staff ranking; the heredoc cleanup leads, and the gh substitution close sits last because it was built on main after the cleanup
- **Before READY:** the six members in one union screen on the Mini on the group C head, with the standing static test list, every test that names a hook template or the dangerous-command guard, and the update-path test set
- **Record fixes:** six member records get a dated Found line in their Seen before section and the heredoc record gets the section it lacked, from git history, so the fix check reads them; no other text changes

## Self-action
unbounded-self-action: none; none added: the guard changes only refuse or allow a command it already reviews, the routing check and the owner-screen lock only narrow existing actions, the hooks read the password from a private file instead of an argument, and the test change touches no product code.

## Signal vs authority
No authority added: the guard keeps its existing authority and only classifies two more shapes correctly, the routing check refuses a mismatched session instead of delivering, the owner-screen lock lets one wait answer while the other waits, and the hooks keep the same server calls with the password moved off the command line.

## Multi-machine posture
Each machine gets the changes with its next update; the hook and guard templates are rewritten on update as built-in hooks always are, and the routing and owner-screen checks read only this machine.

## Rollback cost
Revert the commit: the guard again flags a heredoc cleanup and again lets a gh command with a hidden substitution through, a topic message again goes to a live session without the record check, two waits can again answer one owner screen, the hooks again put the password in curl arguments, and the lifecycle test can again need a retry. Landing needs no restart; installing needs the normal restart, which rewrites the built-in hooks.

## Seen before

- **Searched:** each member record, both dangerous-command guard copies and their tests, the topic routing path and the session registry, the account-owner screen answer path, the session-start and compaction-recovery hooks, the context budget sentinel lifecycle test, and the main history of the touched files
- **Found:** 13 to 15 Dec 2026: the bearer token in hook curl arguments, two readiness waits answering one owner screen, routing on liveness alone, a heredoc cleanup flagged as whole-disk deletion, a hidden word inside a gh substitution allowed, and two retried lifecycle test runs on main
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Jobs and Projects (non-author of all six), 15 Dec 2026: CONCUR on static review of the six-member composition on the group C head, union tree 5ad9e4ba; both guard copies check the full command for substitutions before heredoc removal, independent of the cleanup exception; topic routing checks the registered session record while the dialog lock serializes answers per session; all six changes are accounted for, including the identical curl test helper already on the base
