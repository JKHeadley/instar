# Side-Effects Review — A message handed on after a session ended is whole

**Version / slug:** `group-a-message-handed-on-after-a-session-ended-is-whole`

**Change class:** correction — corrects: observed: on 28 December 2026 a trial session on release 1.3.2895 ended without a reply, and the next session got a tapped answer cut off after 200 characters as the newest message — surface: messages to a session

## Three questions

1. **Harm removed, and how often:** when a session ends without a reply, the next one gets the whole message and not only its beginning. Seen twice on 28 December 2026 in a trial with a stand-in; in one of the two the conversation history did not carry the rest either. The kept server logs show no such case.
2. **Smallest change:** the program remembers the whole text instead of its first 200 characters, in the two places where it stores it. Nothing else changes.
3. **Left out on purpose:** fetching the text again by its message number. It would need a second lookup and a rule for a message that is not found; the text is at hand already.

## What is known and what is inferred

- Known: the text lies in memory only. If the server itself ends in the same minutes, this way does not hand it on, as before.
- Known: a message is handed on only within ten minutes, as before.
- Known: for iMessage only the remembered text is shown by a test. The hand-over there takes the route for Telegram with a number made from the sender, today as before, so it is not claimed that the next session gets it.

## What changes

- `src/core/SessionManager.ts`: the record of a message without a reply holds the whole text, for Telegram (typed messages and tapped answers) and for iMessage.
- `tests/unit/session-telegram-inject.test.ts`: one case in two rows, a long typed message and a long accepted answer; the session ends, the whole text is handed on once.
- `tests/unit/imessage-session-injection.test.ts`: the case for a long message also looks at what is remembered, not at the hand-over.

## 1. Over-block

None. A refused answer is still not remembered, and a message with a reply is forgotten at once.

## 2. Under-block

A session that ends after more than ten minutes still hands on nothing.

## 3. Level-of-abstraction fit

In the one record the recovery reads from.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None. The text is stored as it came.

## 5. Interactions

One listener reads the text and gives it to the route that starts the next session. The two other readers only ask whether a message is waiting. No log line and no status shows the text, before or after.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set.

## 6c. Delight the user

Nobody has to write a long message a second time because a session ended.

## Self-action
none new; the existing hand-over after the end of a session now carries the whole text.

## Simplest robust route
simplestRobustRoute: Required outcome: the next session works on what the person wrote. A larger number instead of 200 is out, because every fixed length cuts some message. Failure prevented: an answer to half a request that looks complete. Guard: both rows and the iMessage check fail with the old length.

## 7. Multi-machine posture
machine-local BY DESIGN: The record lies in the memory of the machine that runs the session. Reason: machine-local, since the recovery starts there too.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place that stores or reads this record, and the tests that use it
- **Found:** two places that cut the text, one listener that hands it on
- **Differs:** the text of the first message of a new session is stored elsewhere and was whole already.

## Constitution check

The check was run once on this text, on 28 December 2026 at 04:33, and it completed. Three remarks, all about rules that are older than this change and stay as they are. First, a message is handed on only within ten minutes: the limit keeps an old message from being answered after a newer one; it is not judged here. Second, the record lies in memory only: it is not the only copy, the message stands in the log of the conversation, and a separate watch looks for conversations without a reply. Third, the record belongs to one machine: the recovery starts on the machine where the session ended. This change only makes the text whole that is handed on. The sentence that says what is not shown for iMessage was added after the check, at the wish of the reader.

## Second-pass review

**Reviewer:** No Security Stalls (non-author) read the whole code difference on the final base before the seal, and both heads against each other: PASS on the code head. Asked for in this paper: that nothing is promised for an iMessage beyond the stored text.
