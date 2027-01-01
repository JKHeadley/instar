- **Harm:** five minutes after a letter is handed to a session, the server looks whether it stands in the conversation. If not, it hands the letter over once more, and if that fails too, it tells the sender. For a Codex conversation that was resumed days after it began, the server found no conversation at all. So it could never say that a letter had arrived, and a letter that was really lost there would have been neither repeated nor reported.
- **Smallest change:** The server already knows how to find the day a Codex conversation began: the date is part of its number, and another place in the program reads it there. The check now uses the same function. No setting, no store and no second search is added.
- **Left out on purpose:** A conversation whose number carries no date is looked for as before, around the start of the session. The time limits, the one repeat and the notice to the sender stay as they are.

# Side-Effects Review — Group: a letter to a resumed Codex conversation is confirmed as arrived

**Version / slug:** `group-old-thread-read`

**Change class:** correction — corrects: observed: letters to a Codex conversation that was resumed two days after it began were never confirmed, although they stood in it — surface: a letter to such a conversation is confirmed as arrived, and one that was lost with a session that has ended is reported to its sender, as for every other Codex session

## Composition

The single member is upgrades/side-effects/old-thread-read.md, with its plain record upgrades/side-effects/old-thread-read.eli16.md and its release fragment upgrades/next/old-thread-read.md.

## Summary of the change

The check whether a letter arrived searched only around the last start of the session. A conversation resumed days later lies in the folder of its first day, so its letters were never confirmed. Tier 1.

## Decision-point inventory

- which day folders are searched for a conversation — invariant; basis: enumerable-domain; evidence: the program files a conversation under the day it began; that day is part of its number, and the days around the start of the session are kept as well.

## A conversation resumed two days later

A Codex conversation begins on Tuesday. On Thursday its session is started again and goes on with the same conversation. A letter comes in on Thursday. The conversation file still lies in the folder of Tuesday. The server used to look only in the folders of Wednesday to Friday and found nothing. Now it looks in the folder of Tuesday too and sees that the letter has arrived.

## 1. Over-block

Nothing is refused or held back. The search looks in at most three more day folders, and a file counts only when its name ends with the full number of the conversation.

## 2. Under-block

If the number carries no date and the session was resumed later, the letter stays unconfirmed, as today. While a Codex session is running, a missing letter still gives no answer, because Codex writes a waiting letter into the file only at the end of its step. The repeat and the notice come once the session has ended, as today.

## 3. Level-of-abstraction fit

In the one function that finds the conversation file for this check. The check itself and what follows from it are not touched.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

When the session has ended and the letter really is missing, the repeat and the notice that exist for all sessions now happen there too. A letter that stands there is marked as arrived and is never repeated.

## 6. External surfaces

Nothing new is shown or sent to a person. A sending session can now get the existing notice about a lost letter for such a conversation as well.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen, message or button changes

## 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The conversation file lies on the computer that runs the session, and that computer does the check, as before. The result goes back to a sender on another computer the existing way.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 3 findings. One changed the text, none changed a line of the program.

- Judgment Within Floors, the five minutes and the one repeat: both exist today for all sessions and this change does not touch them. It only makes the look possible where it found nothing before.
- Verify the State, Not Its Symbol, the newest copy of a conversation could be an incomplete one: the rule that the newest copy counts exists today. A copy that was not written to since the letter was handed over gives no answer, and no letter is repeated because of it. The same holds for a Codex session that is still running.
- No Deferrals, the text promised a look at the first real letter: right for this paper. The sentence is out. The look after the installation is recorded as a task of its own.

## Conclusion

The check finds a resumed Codex conversation by the day on which it began.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no repetition of its own. The existing check hands a missing letter over once more at most and then tells the sender.

## Evidence pointers

tests/unit/delivered-means-read.test.ts.

## Seen before

- **Searched:** open and landed changes to the check whether a letter arrived, and other places that look for a Codex conversation file.
- **Found:** the check, the one repeat and the notice to the sender exist. Another place already reads the first day from the number of the conversation.
- **Reused:** that function, and the existing search with its rule that the newest copy counts.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

The code and this package are read together, before the change is issued, by a session that did not write them.
