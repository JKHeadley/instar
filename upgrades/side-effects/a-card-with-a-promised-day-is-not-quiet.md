# A card whose next update is promised no longer says that the agent went quiet: side effects

**Change class:** correction — corrects: observed: on 1 January 2027 a card with a promised update ahead was shown as quiet, and its chat line named a false reason — surface: the status line of a work card and its line in the chat

Tier 1. Runtime file: src/core/WorkBoardRuntime.ts, src/core/WorkBoardService.ts, src/core/WorkCardStore.ts, src/core/WorkBoardPickupController.ts and src/core/workBoardViews.ts, with docs/specs/agent-work-cards-default.md and its plain version. Test file: tests/unit/agent-work-cards-runtime.test.ts.

- **Harm removed.** On 1 January 2027 a work card said "The agent has gone quiet on this", although the promise behind it named the next day for its update. The chat got a second wrong line: the card could not be handed to the agent because "the agent keeps changing this card". Nobody had changed it. There had only been no note for a day.
- **Smallest change.** The board already asks the promised day for cards that a running conversation holds. Now the same lookup also counts for the other cards. A new note clears an earlier quiet mark, and the sentence about a silence says what really happened, with the day of the last progress.
- **Left out on purpose.** How long a card may be silent stays the same, and so does the one automatic attempt. A card without a promised day, or whose day has passed, still turns quiet. An agent that keeps moving its promised day keeps the card from turning quiet; the moved day stays visible on the card. On the web page the sentence stands under "Details", as before.
- **Over-block and under-block.** A card can look busy for as long as its promised day lies ahead, also if nobody works on it. The card names that day, so the reader can judge it. With several open promises the latest day counts; an earlier one that is overdue still stands in the list of late promises.
- **Failure.** If the promises cannot be found, no day counts and the card turns quiet after the usual time, as before.
- **Does the server wait?** No. The promises are read once for each look at the board and shared by all cards in it.
- **Layer and authority.** The change shows a state. It approves nothing, starts nothing and sends nothing new. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Notes, marks and promises are already copied between the computers. The order of a note and a mark is decided by the shared order of the records, not by the clock of one computer.
- **External surfaces.** Two sentences on a card and one line in the chat have new words. No new page, route, setting or message.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: does a card with a promised day ahead name that day, and does a card marked as quiet earlier lose the mark when its promised day lies ahead? Until then the change is proven by tests only.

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

## Framework generality

The board works the same for every agent framework.
