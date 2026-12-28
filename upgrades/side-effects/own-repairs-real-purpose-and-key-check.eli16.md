# Repairs in hand leave the list, long talks keep their purpose, and new records are checked first

**Change class:** correction — corrects: observed: the general notice for an automatic sign-in repair stayed on the list after the matching account row had been removed; on 26 December 2026 the text an agent gets after its conversation is shortened named the first message of the conversation as its purpose, also when that message was only a short go-ahead, and a message of the last days could be missing; with many old session files the check for keys came to a new file only after the whole backlog, because each pass went through the same list from its start and still opened every other file when its share was used up — surface: the list of things that need the owner, and its diagnostic replay and the text an agent gets after a long conversation is shortened and the check of session records and logs for keys, shown on GET /credential-scrub

These three small changes share no file and are tested together.

If your computers are repairing a sign-in themselves, the notice about it no longer stands on the list of things that need you. If one of them needs you, it stays.

After a long conversation is shortened, your agent starts from the purpose you approved, or from one of your own sentences with a note that an agent chose it, or is told that no purpose is known. What you wrote in the last seven days always stands there.

If a key got into a conversation record by accident, your agent now finds it sooner: the check starts with the newest records and still works off the old ones.

To undo all three, revert the change.

## Automatic sign-in repairs stay off the list of things that need you

Two computers can report the same sign-in problem. If both are handling it themselves, you can carry on without opening the accounts page. If either computer needs you, the notice stays visible.

The general notice for an automatic sign-in repair stayed on the list after the matching account row had been removed. The list keeps the machine identifiers when notices are grouped. It hides the notice only when the current account and repair answers show automatic handling for every machine involved.

An incomplete answer, an unknown machine or an unrelated request stays visible. A real sign-in may appear twice if the descriptions differ. This keeps a possible request available. The sign-in process, permissions and messages outside this list stay unchanged. Turning the filter off keeps the original list behavior.

Every machine mentioned by a grouped notice must have a matching account row in this answer. Names can coincide, so only identifiers count. The check adds no network wait. The existing permissions and ownership checks still apply.

A read-only comparison removed only the automatic notice. The notice remained in five variations with missing information or an approval requirement. The replay gives a reason for each hidden notice.

To undo the change, revert it.

## A long conversation keeps its real purpose at the top

A long conversation with your agent is shortened from time to time, because only so much fits at once. Afterwards the agent gets a text that tells it where things stand. At the top stood what the conversation is for.

But the program simply took the first message. If somebody opened a conversation with "Good morning, please go on", then that was the purpose. The agent could not know better.

Now the text shows the purpose you approved. If there is none, it may show one of your own sentences that an agent chose, for example "Please teach the parrot to whistle". It then says plainly that an agent chose it and that you did not approve it as the purpose. The program compares the sentence with your message, word for word. If it does not stand there, it is not shown. If there is nothing at all, the text says so.

The second part is about time. What you wrote in the last seven days now always stands in the text: whole when it is short, else its beginning with a number under which the agent finds the rest.

Nothing you wrote is changed or removed.

To undo the change, revert it.

## The check of old files for keys reaches new files first and leaves no folder waiting

Keys and passwords do not belong in the records of a conversation. If one gets in there by accident, a check finds it later and makes it unreadable. It goes through the records and logs bit by bit, so that it does not slow the computer down.

Until now it always started at the same end of the list. If there were many old files, a new one had to wait until all of them were done. That is the wrong way around, because in the new files the work of today is written.

Now the check divides each pass. One half goes to the files that were written last. The other half goes to those that have not changed for the longest time. So the new ones are done soon, and the old ones still get done, piece by piece.

When a pass has used its amount, it now stops. Before, it opened every other file for nothing. The rest is only counted, and the count never says “checked” for something that nobody has read.

A few files have a line so long that the check cannot read it. Such a file was tried again in every pass and used up a large part of it. Now it is tried once, stays marked as not checked, and is tried again when it changes.

A file in the middle, neither new nor old, waits until its turn comes from one of the two sides. The amount per pass is the same as before.

To undo the change, revert it.
