# A part never there does not fail a restart, and a missing figure is not a silent machine

**Change class:** correction — corrects: observed: on 25 and 26 December 2026 the check after a restart ended as failed on a machine that had come back completely, only because three parts were missing that were not there before either; on 27 December 2026 the live Machines page said that all machines had answered, and under two of them "Using Not answering" — surface: the check after a machine restart and the words on the Machines page and in the phone app about how much a machine is using

These two small changes share no file and are tested together.

After a restart the agent checks whether everything came back. It counted a helper, a relay or a tunnel as lost even if the computer never had one. Now it compares these three with how they were before. What worked before and is gone still fails.

If one of your computers was running but could not say how much of it the agent is using, the Machines page wrote "Using Not answering", as if the computer were gone. Now the line says that only the figures are unavailable.

To undo both, revert the change.

## A part that was missing before a restart does not fail the check after it

Change class: correction — corrects: observed: on 2026-12-25 and 2026-12-26 the check after a restart ended as failed on a machine that had come back completely, only because three parts were missing that were not there before either — surface: the check after a machine restart, and the restarts a machine does by itself

When you come home from a journey, you check whether everything is still there. If you never had a piano, "the piano is missing" is not a reason to call the police.

The agent did exactly that. After every restart of its computer it went through a list: is the helper there that wakes the server, is the connection to other agents there, is the way in from outside there? On one computer these three were never set up. The check said "failed" every time, although nothing was lost.

That was not only untidy. After a failed check a computer may not restart by itself any more, for good reason. This one was locked out for a reason that did not exist.

Now the agent writes down before the restart which of these parts work, and compares. Missing before and after: noted, but no fault of the restart. There once and gone afterwards: a fault, as always, even if it happened to be away at the last look. And if nobody wrote anything down before, it stays strict.

To undo the change, revert it. The record then has one line more than the older version reads; that version ignores it.

## A machine without resource figures is not called silent

The Machines page shows a card for each computer your agent runs on. The card says whether the computer is there, and under it how much the agent is using.

These are two separate questions. Sometimes a computer answers the first one and not the second, for example just after a restart. The page then wrote "Using Not answering". That sounded as if the computer was gone, while the headline said that all computers were answering.

Now the line says what is really missing: "Resource use: Figures unavailable". "Using" is written only in front of real figures, such as "Using 30% CPU · 2.0 GB".

A computer that really is gone is still described as such, on its own line. If you tap a card, the page that opens uses the same words under "What's using it".

Nothing else changes: the page asks the same questions as before, and there is nothing for you to set or to do.

To undo the change, revert it.
