- **Harm:** On 1 January 2027 a work card said "The agent has gone quiet on this", although the promise behind it named the next day for its update. The chat got a second wrong line: the card could not be handed to the agent because "the agent keeps changing this card". Nobody had changed it. There had only been no note for a day.
- **Smallest change:** The board already asks the promised day for cards that a running conversation holds. Now the same lookup also counts for the other cards. A new note clears an earlier quiet mark, and the sentence about a silence says what really happened, with the day of the last progress.
- **Left out on purpose:** How long a card may be silent stays the same, and so does the one automatic attempt. A card without a promised day, or whose day has passed, still turns quiet. An agent that keeps moving its promised day keeps the card from turning quiet; the moved day stays visible on the card. On the web page the sentence stands under "Details", as before.

# Side-Effects Review — Group: a card whose next update is promised no longer says that the agent went quiet

**Version / slug:** `group-a-card-with-a-promised-day-is-not-quiet`

**Change class:** correction — corrects: observed: on 1 January 2027 a card with a promised update ahead was shown as quiet, and its chat line named a false reason — surface: the status line of a work card and its line in the chat

## Summary of the change

The view of a card asks the linked open promises for the next promised day, with the lookup that held cards already use. While that day lies ahead, the card is not quiet, an earlier quiet mark is not shown, and no automatic attempt starts. A newer note of the agent ends the mark as well. The sentences are written in one place and carry the day.

## Composition

The single member is upgrades/side-effects/a-card-with-a-promised-day-is-not-quiet.md, with its plain record upgrades/side-effects/a-card-with-a-promised-day-is-not-quiet.eli16.md and its release fragment upgrades/next/a-card-with-a-promised-day-is-not-quiet.md.

## Decision-point inventory

The promised day comes from the records of the promises, not from the text of a note. Only open promises count. With several, the latest next update counts, as for held cards.

## 1. Over-block

None. The change refuses nothing.

## 2. Under-block

A promise that is not linked to its card is not seen, so that card turns quiet as before.

## 3. Level-of-abstraction fit

Simplest sound route: The status of a card is decided in one place, and the lookup for the promised day existed. A second status or a timer would repeat them.

## Framework generality

The board works the same for every agent framework.

## 4. Signal and authority

The change shows a state. It approves nothing, starts nothing and sends nothing new. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The automatic attempt and the shown state use the same day, so a card cannot be tried again while it says that its update is still ahead. An older attempt never becomes active because a mark is hidden.

## 6. External surfaces

Two sentences on a card and one line in the chat have new words. No new page, route, setting or message.

## 6b. Operator-surface quality

The check matches the changed file src/core/workBoardViews.ts by its name. It gives a card its status line.

1. **Leads with its primary action:** unchanged. The buttons of the card stay as they are; a card that waits for its promised day offers no "Try again", because nothing failed.
2. **Raw internals as primary content:** none. The line that blamed repeated changes of the card is gone for a silence.
3. **Destructive actions de-emphasized:** unchanged.
4. **Plain language at phone width:** both sentences are short, name a day, and fit on two lines at 390 pixels.

**Agent proposes, operator approves:** unchanged. The sentences are information. They ask for nothing and allow nothing.

## 6c. Delight the user

The card now answers the question a reader has when it is silent: when do I hear more?

Without the change the card says "The agent has gone quiet on this", also with an update promised for a later day. With it the card says "Next update promised for January 14.", and only when nothing is promised or that day has passed in silence "No progress has been written here since January 1."

Before: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/before-promised-390.png

After: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/after-promised-390.png

Before: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/before-promised-1280.png

After: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/after-promised-1280.png

Before: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/before-silent-390.png

After: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/after-silent-390.png

Before: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/before-silent-1280.png

After: upgrades/side-effects/shots/a-card-with-a-promised-day-is-not-quiet/after-silent-1280.png

## 7. Multi-machine posture

Notes, marks and promises are already copied between the computers. The order of a note and a mark is decided by the shared order of the records, not by the clock of one computer.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A silent card and a card that waits for its promised day can now be told apart. On the code before the change seven planned cases fail on their assertions: the promised day on a silent card, one lookup for the whole board, the exact moment the day arrives, an earlier mark that a new day hides, a newer note that clears it, the dated sentences, and a promise that arrives just before the mark. All seven pass with the change.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change removes a wrong line and adds no repeated action. The one automatic attempt keeps its limit.

## Evidence pointers

tests/unit/agent-work-cards-runtime.test.ts. On the code before the change seven planned cases fail on their assertions: the promised day on a silent card, one lookup for the whole board, the exact moment the day arrives, an earlier mark that a new day hides, a newer note that clears it, the dated sentences, and a promise that arrives just before the mark. All seven pass with the change.

## Seen before

- **Searched:** the status of work cards, the lines written into the chat, and earlier changes about silent cards.
- **Found:** #5742 asks the promised day before it reminds a conversation that holds a card.
- **Difference:** that covered held cards only. The same lookup is used here for all others.

## Constitution check

One completed run on 1 January 2027, 113 standards, four possible points:

- **The one automatic attempt (Judgment Within Floors):** not changed here. A busy system does not use the attempt up; the board waits and tries again. What happens after a second silence is improved in the next change, which tells the session working on the project instead of leaving the card to the person who asked.
- **Several promises on one card (Verify the State, Not Its Symbol):** kept, and written down as a limit. The latest next update counts, the same as for cards that a conversation holds, so both kinds of card answer alike. An earlier promise that is overdue is not hidden: the list of late promises shows it as before. An open card with one promise overdue and another ahead was looked for and not found.
- **A day that is moved again and again (Autonomous Throughput Floor):** kept, and written down as a limit. Only the agent that knows the work moves the day, so this is not a stop made without reading the case. The card shows the new day to everybody who opens it.
- **Proof on the real surface (Live-User-Channel Proof Before Done):** right, it cannot be shown before the change is installed. Within a day after the installation the card and the line in the chat are looked at on the installed program, with invented content. Until then this is called ready, not done.

## Second-pass review

**Reviewer:** One Decision Card, January 1, 2027.
**Verdict:** PASS on the code on 3f2505cb against ab73e159.

The reviewer read all changed source lines, the planned failures and the new cases in three rounds. The first round asked for three changes: one lookup of the promises for the whole board, the moment at which a note ends the quiet mark, and the wording of dates. The second asked for a clearer name and one more case, a promise that arrives just before the mark. Both are in. The code was written in Codex, not by the reviewer. The reviewer did not run the tests. Test receipts and package review are separate.

The code was read on an earlier base. Its own lines are equal on this head, compared line by line, so the verdict holds.

**Pictures:** the Dashboard Makeover session opened all eight on January 1, 2027 and said yes: before-silent-390.png, before-silent-1280.png, after-silent-390.png, after-silent-1280.png, before-promised-390.png, before-promised-1280.png, after-promised-390.png and after-promised-1280.png. They show invented cards on the page of an earlier head with the same changed lines.
