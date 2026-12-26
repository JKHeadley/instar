# Closed projects stay closed, two ways back stay open, and your own words come before a summary

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and in a trial with an invented project, a project that was just closed stood in the Work list again as an untracked one; two of twelve steps between installed versions would refuse the way back to the older version only because the regular look at all sessions had changed in other lines; on 2026-12-25 the login between the machines of one agent could only be switched on for all of them at once, and every start of the server removed all its login keys; on 26 December 2026, in a copy of one long conversation, the summary written by a model had grown to about 19,000 characters, and the full text after a compaction held most lasting messages of the operator only as one line — surface: GET /work/projects and the way back to the version before and the login between the machines of one agent and the text an agent receives after a compaction

These four small changes share no file and are tested together.

Your agent keeps two records about a project. One is the tracking, which ends when you close the project. The other is an older list that still calls it active. The Work list shows both, so a project you had just closed came back at once as one that nobody checks. Now it stays out until you reopen it or enter it anew.

When a new version causes trouble, your agent can go back to the one before. While messages are on their way it does so only if both versions treat them the same way. It compared a piece of the program that was much too large, so changes that have nothing to do with messages refused the way back. Now the few lines about messages stand on their own and are still compared word for word.

If your agent runs on several computers, it can be allowed to log in from one to the other. There was one switch for all computers together. Now there is a written list, and only computers on it take part. Until now the keys were also taken away each time a server stopped, just when somebody might need to get in and help. Now a key that works stays until its computer is taken off the list or no longer belongs to the agent.

When a long conversation is shortened, your agent gets a text to read again. Your own words and a summary written by a model share the room in it. Until now a long summary could push your words aside, also the ones you meant to last. Now your lasting words go first, and older parts of the summary make room. Nothing is deleted.

To undo all four, revert the change.

## A closed project stays out of the Work list

Your agent keeps two records about a project. One belongs to the Chief of Staff, which checks how the project is going. The other is an older list of projects, the registry.

The Work list shows both. A project that the Chief of Staff checks is shown with its state. A project that only the registry knows is shown too, with the words "Recorded as active, no progress check". That way nothing is forgotten.

But closing a project ends only the first record. The registry still calls it active. So the list would drop the project you closed and at once show it again, as one that nobody checks.

Now the list asks one more question: was this project closed, and not opened again? If so, it is left out.

Three things are looked at with care. If you reopen the project, it is back with its state, once and not twice. If somebody enters a new project for the same chat after the closing, that is a new start, and it is shown. And if the agent cannot read which projects were closed, it hides nothing. It shows everything and says what it could not check.

A paused project is not a closed one. It stays in the list as before.

To undo the change, revert it.

## The way back is not refused for unrelated changes

**1. Harm removed.** When a new version of the server causes trouble, the server can go back to the version before. While messages are on their way it may do so only if both versions treat the records of these messages in the same way; otherwise a message could be lost or arrive twice. To find out, it compares the pieces of the program that name these records. One of these pieces was much too large: the long method that looks at all sessions every few seconds. It names the records only in its last lines, but it is changed often for quite different reasons. Of twelve steps between installed versions, two would have refused the way back only because of that.

**2. Smallest change.** The few lines that deal with messages move into a small method of their own. The long method calls it at the same place. Not one of the lines changes what it does.

**3. Left out.** The comparison itself is not loosened, no list of exceptions is made, and no other place is touched.

## What already exists

The comparison looks at every built file by itself and counts a method as a whole. That is right for safety: a change in the middle of a method can matter for its end.

## What is new

Only the border between two methods. The part that counts gets about a quarter smaller in this file.

## What could go wrong

The comparison no longer sees at which place the small method is called. A test therefore holds that place: if someone moves or drops the call, the test turns red before such a version exists. The small method itself is still compared word for word. The very first step across this change is refused, because the older version does not have the new method.

## What needs a decision

Nothing.

## The login between machines needs a written list

Change class: correction — corrects: observed: on 2026-12-25 the login between the machines of one agent could only be switched on for all of them at once, and every start of the server removed all its login keys — surface: the login between the machines of one agent

Imagine a family with several houses. Each house should be able to open the door of the others, so that somebody can help when something is wrong there. The keys were prepared long ago, but only for practice. No door was ever opened with them.

There was one switch for all houses together. Whoever turned it on gave a key to every house, also to one that should not take part. Now there is a written list. A house gets a key only if it stands on the list, and the house that gives the key must stand on it too. If there is no list, no new keys are given; a key that was given earlier still works, and the status says who has one.

There was a second problem. When the caretaker of a house went to sleep, he collected all the keys he had handed out. In the morning he gave them out again. So nobody could get in while he slept, and that is just when help is needed. Now a key that was tried and works stays where it is.

A key is taken back in three cases: the house no longer belongs to the family, somebody crossed it off the list, or somebody turned the whole thing off on purpose.

If the caretaker cannot find his address book one morning, he takes back nothing. A lost book does not mean that a house has left the family. Keys that people made by hand are never touched.

## A long summary gives way to what the owner said to last

When a long conversation with an agent is condensed, the agent gets a text to read again. Two things share the room in it: your own words, and a summary that a model wrote about the whole conversation.

Nobody had said which of the two goes first. The summary took as much room as it liked. When it grew, your messages had to shrink to their first few words, also the ones you meant to last.

Now your lasting messages go first. If they do not all fit, older parts of the summary are left out. Its beginning and its newest part always stay, so the agent still sees what the conversation is about and where it stands. A line says how much is missing and where the whole summary is stored.

What this does not do: it does not make the text longer, and it changes nothing in conversations where everything fits. With very many lasting messages, the oldest still stand there as one line that says where to read them. Nothing is deleted. To undo it, revert the change.
