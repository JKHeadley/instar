# Projects show their next step and a late check, and long histories stay whole

**Change class:** correction — corrects: observed: on 30 December 2026 the next step of 39 of 40 projects stood on record, and only 9 of 40 project pages showed any day; a project journal copied into a single file became incomplete to its reader above 64 MiB; on 29 December 2026 a session was asked about each quiet request card in a letter of its own, also while the promise behind the card had its next day still ahead, and cards whose promise was already delivered got the words that nothing had been written; on December 29, 2026, two project summaries showed a check deadline earlier than the latest inspection — surface: the page with the numbers of one project and project history on a receiving computer and the letters a session gets about request cards it holds and the Work page and project summary now use the scheduled check time and identify overdue checks

These four small changes share no file and are tested together.

Each page of a project shows a goal and numbers. It now also shows the next step and the day for it. When there is no day yet, it says so. A step whose day has passed is not shown as the next one.

Each computer keeps a copy of the project history it gets from another computer. When that copy grew too large to read, the computer that takes over could no longer tell whether it had all of it. The receiver now keeps the history in smaller files and checks where to go on after a restart.

When your agent takes on a request, a session holds a card for it. If nothing is written on that card for a while, the session is asked. Now it is asked at most once a day in one letter for all its cards, and not before the day it has promised. When the promise is already kept, the letter asks whether everything you wanted is done.

When you open a project on the Work page, you can see when its next automatic check is due. An inspection can move that time even when the agent cannot go on with the work yet. If the check is late, the page now tells you since when.

To undo all four, revert the change.

## Each project's page shows its next step and the day for it

Tom keeps a big board in the garden shed. It says how fast the gate opens, and a needle shows whether it gets better.

Grandma looks at the board every evening. "Nice," she says. "And what happens next?"

"That is in my notebook," says Tom.

"But I am looking at the board!" says Grandma.

So Tom writes one line under the needle: "Next: plant the hedge, January 4."

He makes three rules for the line. If the notebook already says the day, he does not write it twice. If a day is over, that step is not "next" any more. And if he does not know the day yet, he writes "no day yet", so nobody has to guess.

What if the notebook gets wet and nobody can read it? Then the line stays empty. The needle still works.

To undo the change, revert it.

## A long project journal stays readable on another computer

Each computer keeps a copy of the project history it receives from another computer. If that copy grew too large to read, the computer taking over could no longer tell whether it had the whole history.

The receiver now keeps the history in smaller files and checks where to continue after a restart. When the sender starts a replacement history, the receiver puts all parts of the old copy aside first.

An older copy already over 64 MiB still needs attention. The agent checks the original history, preserves the affected copy and fetches a fresh one.

For example, if the last file ends at entry 500, the receiver asks for the entries after 500. If the computer restarts before the next entry is complete, it can still find that number in the previous file. The agent checks that the sender has the history before moving an affected copy aside. It preserves the copy instead of deleting it.

To undo the change, revert it.

## Quiet request cards ask in one letter a day, and not before the promised day

Tom looks after five borrowed books. The librarian wants to know how each of them is doing.

Until now she wrote him a card for every book. Five cards lay in his letter box, all with the same question. One was about a book he had promised to bring back on Friday, and it was only Tuesday. Another was about a book that already stood on the shelf again.

Now she looks at her list first. Tom said Friday for the green book, so she waits until Friday is over. For the others she takes one sheet of paper and writes one line for each book. She sends no second sheet on the same day.

For the book that is back she asks something else: "Was that all, or is there a second part?" That is the question that helps.

If Friday passes without a word, Tom first gets a reminder. Only when he stays silent after that does somebody else look after the green book. And if a reader comes to the desk and asks for it, the reader comes first, as always.

To undo the change, revert it.

## The Work page shows when an automatic project check is due

An inspection can move the next automatic check without giving the system permission to restart a session. The summary used to confuse those times. It now uses the same check schedule as the project loop. If the deadline has passed, the page tells you which automatic check is late.

Imagine opening a project at 14:30. The page says the next check is at 14:00. You might wonder whether the system checked the project while you were away. The last check tells you what already happened. The scheduled time tells you when another check is due. If that time has passed, the page now says the automatic check is overdue and gives the time it was due. You do not need to press a button to clear that message.

A project can also be waiting for something. The system may have looked at it recently and found that it still has to wait. That inspection counts when the system works out when to look again. It does not mean work resumed. You can still ask for an update, and a request that needs your answer remains separate. The page uses your device clock to decide whether the scheduled time has passed.

To undo the change, revert it.
