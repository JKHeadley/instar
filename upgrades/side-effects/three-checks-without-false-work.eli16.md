# Three checks stop raising false work: a push, an order list and a letter

**Change class:** correction — corrects: observed: a push that held only workflow files and lists spent about three and a half of its four and a half minutes on a search that cannot find anything, seen on 27 December 2026; on 27 December 2026 every entry of the daily lists of given orders stood there only because the call that withdrew or moved the order carried no name; most of the commands stopped for "nothing found" between 15 and 26 December 2026 were letters between sessions — surface: the check before every push and the daily list of given orders and the check before a message is sent

These three small changes share no file and are tested together.

A push that only holds workflow files, lists or shell scripts no longer waits for a search that cannot find anything.

The daily list of given orders shows only what needs the one who gave them.

The check before sending recognises a letter between sessions however its command writes the address.

To undo all three, revert the change.

## A push of workflow files alone starts no search for tests

Before a change leaves our computer, a few quick checks look at it. One of them asks: which tests have to do with the files that were changed? It follows the imports from file to file and then runs the tests it finds.

Some files are never imported by anything. The descriptions of what the code host should do are such files, and so are plain lists that lie beside them. For these files the search could only come back empty. But before it came back empty, it read through the whole list of tests, several thousand files. That took more than three minutes, and in this time nothing else that is heavy could run on the same computer.

Now the check knows these files. If a push brings only such files, there is no search. If it also brings a single file of the program, everything is as before.

We looked very closely at what may be left out. We read all 11,285 program and test files and followed every import. Exactly one leads into this folder, to a small program there. Programs in that folder therefore still start the search.

The other checks of a push are the same as before, and before anything becomes part of the program, the complete test still runs.

## The list of given orders leaves out what nobody signed

When one part of an agent gives a task to another part, it writes an order. Once a day it gets a list of the orders that need its attention.

This morning the lists were full, and nothing in them needed anybody. It is like a notice board where every slip says "somebody was at your desk". You run to your desk, and it was you, or the colleague who does the job. They had only forgotten to sign.

After a week nobody looks at such a board. Then the one slip that matters, "this job is late", hangs there unread.

Now a slip without a signature is not put up any more. A slip signed by somebody else still is, and so is every late job. Whoever wants to know what happened to a job can still open its record; every step stands there.

To undo the change, revert it.

## A letter from one session to another is not stopped as if it went to a person

Before an agent sends a message, a small program reads the text. One of its rules looks for sentences that report an empty result, such as "there are no open cases". People have been told such things too quickly before, when the agent had only looked in the wrong place. So the program stops the message once and asks the agent to look again.

This rule is meant for messages to people. Our sessions also write letters to each other, many of them each day, and in those letters "there are no open cases" is often just a plain report. That is why these letters have been exempt since the middle of December.

But the program knew such a letter by one sign only: the full local address, written out in the command. Many sessions write the command in another way. Some hand the letter to a small helper that knows the address. Some let the command fill in the last part of the address. Some leave out the first part. The program did not see that these were letters, and it stopped them.

We counted. In twelve days the rule stopped 175 commands from many sessions. 141 of them were letters between sessions. Each time the agent had to find other words for a true sentence and send the letter again.

Now the program knows these other ways of writing too. We tried it on the full text of all 175 commands, without sending any of them: 141 pass, and none of those 141 went to a person.

The protection for people stays exactly as it was. If a command names any way to reach a person, such as Telegram, Slack or mail, the full check applies, even if the same command also sends a letter to a session. The other rules of the program, for example the one about links, still apply to letters as well.

Nothing has to be set or learned. If the change turns out to be wrong, it is one line that can be put back.
