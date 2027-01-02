# Conversations where a person is waiting move first when a computer goes away: side effects

**Change class:** capability — ladder: not applicable: it only changes the order of a list the server already works through, calls no model, and a revert takes it away

Tier 1. Runtime file: src/commands/server.ts, src/core/StaleOwnerReleaseEngine.ts, src/core/leaderTail.ts, src/monitoring/neverSilent/NeverSilentStore.ts and src/server/neverSilentRoutes.ts. Test file: tests/unit/waiting-people-first.test.ts, tests/unit/StaleOwnerReleaseEngine.test.ts, tests/integration/never-silent-routes.test.ts and tests/e2e/new-leader-unanswered-message.test.ts.

- **Harm removed.** When a computer running an agent goes away, another computer takes over its conversations a few at a time in the order they happen to stand in a list. A conversation where a person is waiting for an answer can sit behind dozens of quiet ones, even though nobody is waiting in those.
- **Smallest change.** Before the claiming computer starts moving conversations from any gone computer, it sorts the eligible list into three groups: first conversations where a person has an unanswered message, next conversations where a person wrote within the last day, and then the rest, keeping the existing order inside each group. It reads the existing never-silent record and the last leader copy once per round instead of adding a new store, and runs the order across all gone computers that share the per-round cap.
- **Left out on purpose.** The pace of takeovers, the wait before a computer counts as gone, who may claim (only the leading computer), and every check and refusal inside the loop stay as they are. A move the operator declined stays declined even if someone is waiting, and app-only conversations still never move on their own. Known limits: a Slack thread whose key differs from its channel's key is not raised; an unanswered message known only from the last leader copy counts as waiting for up to one hour (after that it falls into the second group), and so does not count as waiting when it has no words of its own, such as a photo without a caption; and when never-silent tracking is switched off on the claiming computer, only the last leader copy is read; and if one of the two records cannot be read, the old order stands for that round; a conversation answered through another computer can still count as waiting in this computer's own list, and so can one whose last word was a stop, so it may move a little too early.
- **Over-block and under-block.** None. The change only reorders conversations that the engine is already authorized to claim.
- **Failure.** If reading person messages throws, peopleFirst catches the error and returns the original list unchanged, so every eligible conversation still moves in the old order.
- **Does the server wait?** No new timer or background loop is added. Both existing in-memory stores are read once per tick when at least two eligible conversations are ready to claim.
- **Layer and authority.** This reading only sets order inside the existing claim loop. It grants no claim authority, never overrides lease ownership, and never bypasses a declined move, drain grace window, or claim budget. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the lease holder runs the claim loop and orders eligible conversations. When multiple peer computers are gone in the same tick, their eligible conversations are sorted together under the shared per-round cap. No new state is written or replicated.
- **External surfaces.** No new route, setting, log file, message, or screen element. The existing never-silent store and leader tail helper gain read-only helpers wired into StaleOwnerReleaseEngine.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** stale-owner release claiming, the never-silent obligation store, and the leader tail takeover helper.
- **Found:** both the never-silent store and the leader tail helper already track people's messages and whether they have been answered, and StaleOwnerReleaseEngine already enforces the per-tick cap and refusal guards.
- **Difference:** StaleOwnerReleaseEngine previously walked expired owners and their conversations in map insertion order; it now sorts all eligible conversations across gone owners using those existing sources before applying the cap.

## Constitution check

One completed run, 113 standards, five possible points, answered here. Nothing was changed for them.

- **Why does a waiting message drop to the second group after an hour?** Only when the sole trace of it is the copy the last leader sent. That copy already has this limit: an older message is left to its sender. The message still moves ahead of every quiet conversation. What this computer saw itself has no such limit.
- **Why one day for "wrote recently"?** Nobody in that group waits for an answer, so a little too early or too late does no harm. Every conversation moves either way. A model call for each conversation would slow down the very minutes in which people wait.
- **Does a photo without a caption count?** Yes, where this computer saw the message itself. In the last leader's copy a row without words does not count as waiting; it still puts its conversation into the second group. The papers name the limit.
- **Is Slack treated worse?** A Slack channel is ranked like any other conversation. Only a thread whose key differs from its channel's key is not raised. It still moves, behind those where somebody is known to wait. The papers name the limit.
- **Why does one unreadable record give up the other?** Both are small records in memory, read in one step. If that step fails, the old order stands for that round and the next round reads again. No conversation stays behind for it.

## Framework generality

Applies identically across all agent frameworks because stale-owner release runs in the server ownership layer.
