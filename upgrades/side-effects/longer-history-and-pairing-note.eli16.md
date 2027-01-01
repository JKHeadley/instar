# Long project histories stay readable, unfinished pairings are noted

**Change class:** correction — corrects: observed: The complete reader of the project history refuses a history larger than 64 MiB, even when all its records can be read.; An accepted invitation between two agents stayed unfinished for about two months without a reminder. — surface: the history of projects that the agent and its Chief of Staff page read and the internal record that the agent reads

These two small changes share no file and are tested together.

A librarian may only answer from a book that was read to the end, and was allowed to carry at most one heavy volume. The history of the projects outgrew that, and the answer would have been that the book is incomplete. Now the librarian may carry twice as much of this one book.

Two clubs want to visit each other, and one has accepted the invitation. Then the letter with the date got lost, and for two months nobody noticed. Now the secretary finds a note after three days: this visit was never arranged, please look whether it is still wanted.

To undo both, revert the change.

## The project overview stays available as the history grows

The project overview can keep showing work as more history accumulates. Previously it could disappear when the files together passed 64 MiB. The new limit is 128 MiB. A damaged history still counts as incomplete. The update keeps the original records, so older versions can still read them within their own limits.

Imagine a project that has been running for months. Its recent updates fit in one small file, but earlier decisions are spread across several older files. The overview needs the earlier decisions too. Showing only the recent work could make an unfinished task look complete, so the overview leaves the project information out when the reader cannot check the whole history.

The new allowance covers those older files and the current file together. For the overview it also includes copies received from other computers. An individual copy from another computer still has its own limit of 64 MiB. Reading a longer history can take more time and memory, particularly after a restart. History keeps growing, so it can eventually reach the new limit too.

You do not need to change any settings. Going back to the previous version brings back the smaller allowance. The records themselves stay in place.

To undo the change, revert it.

## An internal reminder for a pairing between agents that was never finished

Your agent can now notice an unfinished pairing. You do not need to do anything when the reminder appears. It goes into the agent’s internal notes.

For example, two agents may start pairing and let the invitation expire before they finish. They can keep asking for separate approvals without realizing what happened. Once the accepted invitation has been waiting for three days, the computer handling the conversation can record a reminder. It checks at startup and every six hours. The reminder tells the agent to handle waiting messages first and look for a newer invitation before considering another one.

The note gives neither agent permission to connect. Your existing approval choices still apply. A paused invitation stays paused. A completed pairing needs no reminder.

The check depends on the computer that holds the unfinished invitation. If another computer takes over, it may never see that invitation. A restart between recording the decision to write a note and saving the note itself can also leave the agent without a reminder.

To undo the change, revert it.
