- **Harm:** When a computer running an agent goes away, another computer takes over its conversations a few at a time in the order they happen to stand in a list. A conversation where a person is waiting for an answer can sit behind dozens of quiet ones, even though nobody is waiting in those.
- **Smallest change:** Before the claiming computer starts moving conversations from any gone computer, it sorts the eligible list into three groups: first conversations where a person has an unanswered message, next conversations where a person wrote within the last day, and then the rest, keeping the existing order inside each group. It reads the existing never-silent record and the last leader copy once per round instead of adding a new store, and runs the order across all gone computers that share the per-round cap.
- **Left out on purpose:** The pace of takeovers, the wait before a computer counts as gone, who may claim (only the leading computer), and every check and refusal inside the loop stay as they are. A move the operator declined stays declined even if someone is waiting, and app-only conversations still never move on their own. Known limits: a Slack thread whose key differs from its channel's key is not raised; an unanswered message known only from the last leader copy counts as waiting for up to one hour (after that it falls into the second group), and so does not count as waiting when it has no words of its own, such as a photo without a caption; and when never-silent tracking is switched off on the claiming computer, only the last leader copy is read; and if one of the two records cannot be read, the old order stands for that round; a conversation answered through another computer can still count as waiting in this computer's own list, and so can one whose last word was a stop, so it may move a little too early.

# Side-Effects Review — Group: conversations where a person is waiting move first when a computer goes away

**Version / slug:** `group-waiting-conversations-move-first`

**Change class:** capability — ladder: not applicable: it only changes the order of a list the server already works through, calls no model, and a revert takes it away

## Summary of the change

StaleOwnerReleaseEngine now collects eligible conversations across all expired owners and sorts them with peopleFirst before applying the per-round claim cap. Priority comes from one per-round read of the existing never-silent store (excluding agent-signed messages) and the last leader tail buffer (including messages typed via the app, excluding agent, relay, and automation rows).

## Composition

The single member is upgrades/side-effects/waiting-conversations-move-first.md, with its plain record upgrades/side-effects/waiting-conversations-move-first.eli16.md and its release fragment upgrades/next/waiting-conversations-move-first.md.

## Decision-point inventory

Waiting messages rank before messages from the last twenty-four hours, which rank before everything else; stable sort preserves original order within each group. Messages signed by an agent, marked as automation or relay, or rejected never count as a person. A conversation with several messages takes its highest priority rank.

## 1. Over-block

None. No conversation is prevented from moving; quiet conversations simply move after waiting and recent ones.

## 2. Under-block

A Slack thread whose key differs from its channel's key is not raised. An unanswered message known only from the last leader copy counts as waiting only while it is within the one-hour tail age window; older ones rank in the last-day group. A message without words, such as a photo without a caption, does not count as waiting there either. If never-silent tracking is disabled on the claiming computer, messages seen only by that computer are not ranked. If reading either source throws, both sources fall back to the original order for that tick.

## 3. Level-of-abstraction fit

Simplest sound route: Ordering happens right before the existing claim loop in StaleOwnerReleaseEngine using two existing read sources, avoiding a duplicate queue or store.

## Framework generality

Applies identically across all agent frameworks because stale-owner release runs in the server ownership layer.

## 4. Signal and authority

This reading only sets order inside the existing claim loop. It grants no claim authority, never overrides lease ownership, and never bypasses a declined move, drain grace window, or claim budget. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Moves the per-tick claim loop after collecting all expired owners so the shared per-tick cap respects priority across multiple gone computers. Claim annotations are now read once per tick instead of once per expired owner. Every per-topic guard (in-flight drain, declined demote, per-topic budget, backoff) stays unchanged inside the loop.

## 6. External surfaces

No new route, setting, log file, message, or screen element. The existing never-silent store and leader tail helper gain read-only helpers wired into StaleOwnerReleaseEngine.

## 6b. Operator-surface quality

No dashboard page, card, form, or user-visible message changes. The change only reorders which eligible conversations the server claims first when a computer goes away.

1. **Leads with its primary action:** no screen or control is added or changed.
2. **Raw internals as primary content:** none are shown to a person.
3. **Destructive actions de-emphasized:** no action or button is drawn.
4. **Plain language at phone width:** no new text appears on a screen.

**Agent proposes, operator approves:** unchanged. A move the operator declined stays declined even when someone is waiting.

## 6c. Delight the user

The benefit is felt directly during an outage: a person waiting for an answer gets picked up first instead of sitting behind quiet conversations.

- Screenshots: no visible change — the change only reorders background takeover in the server; no page, card, or button is drawn from it.

## 7. Multi-machine posture

Only the lease holder runs the claim loop and orders eligible conversations. When multiple peer computers are gone in the same tick, their eligible conversations are sorted together under the shared per-round cap. No new state is written or replicated.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

People waiting for an answer during a computer outage no longer sit behind quiet conversations while takeovers drain at the paced cap. Ten planned cases fail without the change. Seven cases cannot run without the change, because the functions they test are new; three fail on their comparison: two because the old order comes out of the engine, one because the server does not hand the readings to it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no new loop, timer, or retry path. It only reorders a finite list of already-eligible conversations inside an existing bounded tick.

## Evidence pointers

tests/unit/waiting-people-first.test.ts, tests/unit/StaleOwnerReleaseEngine.test.ts, tests/integration/never-silent-routes.test.ts and tests/e2e/new-leader-unanswered-message.test.ts. Ten planned cases fail without the change. Seven cases cannot run without the change, because the functions they test are new; three fail on their comparison: two because the old order comes out of the engine, one because the server does not hand the readings to it.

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

## Second-pass review

**Reviewer:** Echo Bugs, another session than the builder.

**Verdict:** PASS on the code on 30 December 2026 (message e838c1a8).

1. No conversation is left out or taken twice. The order is a sorted copy, and every check, skip rule and limit per round stays the same.
2. The reading uses memory only, once per round, and only when at least two conversations stand in the list. An error gives the old order.
3. No case was found in which an agent counts as a person.
4. The reviewer asked that a message typed in the app counts as waiting too, or that the papers name it. It counts now, and the reviewer read that line as well.
5. The reviewer read the source and did not run the tests. The results stand in the evidence.
