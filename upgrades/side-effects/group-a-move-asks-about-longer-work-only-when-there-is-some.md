- **Harm:** Moving a conversation back from another computer always asked the person to confirm that a piece of longer work would be interrupted. There was no such work. The person had to decide about something that did not exist.
- **Smallest change:** the read of the other computer goes the signed way that other reads between paired computers already take, and "no answer" becomes a state of its own with its own sentence. One small new file holds the second ask; both ways of moving share it.
- **Left out on purpose:** what happens when longer work is really reported: the question, its words and the need for a yes stay as they are. How a pair of computers climbs to passing messages on is not touched. Neither is the hand-over of a move to the leading computer.

# Side-Effects Review — Group: a move asks about longer work only when there is some

**Version / slug:** `group-a-move-asks-about-longer-work-only-when-there-is-some`

**Change class:** correction — corrects: observed: moving a conversation back asked about a run that did not exist — surface: the question before a conversation is moved from one paired computer to another

## Summary of the change

ownerRun.ts asks, asks once more, and gives back a run, no run, or unknown. TransferByNickname.ts turns unknown into its own sentence. AgentServer.ts sends the question signed and refuses to read an incomplete answer as "nothing". ConversationRegistry.ts gives out the number of an app conversation that this computer never held.

## Composition

The single member is upgrades/side-effects/a-move-asks-about-longer-work-only-when-there-is-some.md, with its plain record upgrades/side-effects/a-move-asks-about-longer-work-only-when-there-is-some.eli16.md and its release fragment upgrades/next/a-move-asks-about-longer-work-only-when-there-is-some.md.

## Decision-point inventory

One fixed rule: only a complete list counts as an answer. No text is interpreted and no model is asked.

## 1. Over-block

A move from a computer with the older version asks for a yes, although nothing may be running there.

## 2. Under-block

None known. Only a complete list without this conversation counts as "nothing is running".

## 3. Level-of-abstraction fit

Simplest sound route: the question before a move. The move itself, who holds a conversation and how messages are passed on stay untouched.

## Framework generality

No framework difference. The list of longer work is the same for claude-code, codex-cli, gemini-cli and any other framework.

## 4. Signal and authority

No new authority. The other computer gives a paired computer one more list to read. Whether a conversation may move is decided as before, and longer work is cut only with a yes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment of a model is involved.

## 5. Interactions

After the ask the holder of the conversation is read again, as before: if it changed meanwhile, the move is refused and can be asked for again. That matters more now, because a second ask takes up to about three seconds longer.

## 6. External surfaces

POST /pool/transfer and the move of an app conversation: the new detail "run-state-unknown" with its own sentence, where an invented run stood before. GET /autonomous/sessions is one more read that a paired computer may ask for signed; it changes nothing there.

## 7. Multi-machine posture

The computer that is asked to move the conversation asks the one that holds it, signed between paired computers. Both need this version; with an older one on the other side the person is asked to confirm, as before, but with the true reason.

## 8. Rollback cost

Revert the commit; the old question comes back. Nothing was written.

## Conclusion

The person is asked about real work, or told that it cannot be seen. To be looked at after the installation: on a pair of throwaway agents a conversation without longer work moves back without a question, and one with longer work still asks.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer that repeats: two asks, then an answer for the person.

## Evidence pointers

tests/unit/TransferByNickname.test.ts, tests/unit/pool-route-get.test.ts, tests/unit/app-conversations-pool.test.ts, tests/unit/app-conversation-identity.test.ts, tests/integration/pool-placement-transfer-routes.test.ts, tests/e2e/pool-placement-transfer-alive.test.ts. To be looked at after the installation: on a pair of throwaway agents a conversation without longer work moves back without a question, and one with longer work still asks.

## Seen before

- **Searched:** both ways of moving a conversation (Telegram and the app), who asks the other computer, how that computer checks the question, and what happens with every kind of answer.
- **Found, the cause:** the question went out with the key of the asking computer. Each computer has its own key and accepts no other, so the answer was a refusal every time. The code read a refusal as a run in progress.
- **Found:** a conversation of the app that this computer never held had no local number here, and the check then answered "no run" without asking anybody. The number follows from the conversation itself, so it can be worked out.
- **Found in review:** the signed answer is cleaned of secrets, also inside a number. A row whose number was cleaned could be missed, and an answer without a list read as "no run". Both count as "no answer" now.
- **Honest limit:** a computer with an older version does not know the signed question. Until it is updated, the person is asked, with the sentence that the other computer is not answering.

## Constitution check

One completed run on the final record on 29 December 2026 at 09:56 Pacific, 113 standards, 4 possible points, all answered here:

- **Why two asks and not more (Judgment Within Floors):** the person waits for the move meanwhile. Two asks take a little over eight seconds at the very most. A third would lengthen every move from a computer that is really away. After two, the person reads the true state and can ask again at any time. The cause of the old question was no short failure at all but a refusal each time, and that is repaired.
- **A yes is asked while the state is unknown (Purpose, sign-off for a short list):** this is not new. The move could cut off work in progress, which cannot be put back. The change takes the question away where nothing runs, and tells the true reason where nobody can know.
- **The whole list goes to the other computer (Purpose, least revelation):** both computers belong to the same agent and are paired by its owner; conversations themselves move between them. The question comes signed, only a paired computer is answered, and the list is not kept there. A question for one conversation would need its number, which can differ between the two; the list avoids a wrong "no".
- **The look on two real servers comes after the installation (No Deferrals):** before the seal a move over the real routes of two servers of throwaway agents is a case of this change. The look after the installation is entered in the list of looks.

## Second-pass review

**Reviewer:** Small Failures, a session that did not write the change.

**Verdict:** PASS for the code of the final head, read as text, without a run of its own.

The first reading asked for two repairs, both are in: an answer whose numbers were cleaned of a possible secret counts as "no answer" and never as "nothing is running", and an answer without a list does too, each with a case. A run whose start time cannot be read is named without a number of minutes.

The reviewer read both ways of moving a conversation, the ask and the second ask, the question a paired computer sends and what it may be answered, and the sentence a person reads. Longer work that is reported is still never cut off without a yes, and nothing moves silently while the state is unknown.
