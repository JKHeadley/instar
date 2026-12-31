# Project checks read less, say why they wait and name their rule, and six web pages are right

**Change class:** correction — corrects: observed: With a copied history above 32 MiB, each repeated project check read every unchanged file again, twice.; A project check returned an explanation of the missing evidence, but its retry record kept only the verdict and the time of the next attempt.; A reviewer could read the measurement rule but repeatedly could not tell whether the proposed check really used it.; The configuration guide listed settings that the program ignores. — surface: the project checks on a computer that holds a long history and the record of a project step that has to be checked again and the review of a project step that is proven by a measurement and a reader of the public website

These four small changes are tested together.

A project check looks at the history of this computer and at the copies from the others. Until now it read long stretches again although nothing in them had changed, like a person who reads the whole diary again for every new line. Now the server remembers which pages it has checked and reads only the page that grew. A replaced page is checked anew, and a damaged one is reported.

A project step is sometimes checked again because something is unclear. Until now the record said only that it was unclear, like a note from the workshop that says come back tomorrow without saying why. Now it also says what was missing, or that the answer could not be read, or that the call failed. The step stays open as before.

A library wants orders to arrive within two days, and its project names a measurement for it. The reviewer saw the rule and the measurement on two separate slips and could not tell whether they belonged together. The server had checked that long before. Now it says so, and the reviewer can think about the real question: does this rule prove what is wanted?

A manual that names a switch which is not there costs its reader an evening. The website had such places: settings that nothing reads, three tools that were missing from a list, and a report that claimed more than its trial had shown. The six pages now say what is there. On a phone the list of tools can be read without moving it sideways.

To undo all four, revert the change.

## Repeated project checks reuse unchanged journal files

A project check looks at the history on this computer and the copies it has received from other computers. It used to read long stretches of that history again even if nothing in them had changed.

Now the server remembers what it already checked. When another entry arrives, it can read the file that grew and reuse the unchanged parts. When a file is replaced, the server checks the replacement. If it finds a broken line in an archive, it reports an incomplete history.

The server keeps this information in memory. After a restart it reads the files again. You do not need to change any settings.

For example, when one project receives a new entry, the next check can read the file that contains it without going back through all the earlier files. This saves repeated reading. It does not bring back information that another computer never sent.

To undo the change, revert it.

## Keep the reason a project check was inconclusive

A project can need another check for very different reasons. A reviewer may have found a gap in the evidence. A reply may have arrived in a format the program could not read. The call itself may have failed. Previously all three looked alike in the project record. Someone investigating a delay had to look elsewhere to learn which problem to fix.

The record now keeps up to 600 characters of the explanation when the reviewer explicitly says it cannot decide. If the program cannot read an answer or the call fails, it records a short code for that particular problem. It leaves the raw reply and the error message out of this record.

This applies when a project proposes a check, asks to remove a step or claims a step is complete. The step stays open while the evidence is unclear. The next attempt happens on the same schedule as before. The change adds no message, button or new access to the record.

To undo the change, revert it.

## Explain which measurement rule a project check uses

Suppose a library wants orders to arrive within two days. Its project record names a measurement and gives the rule for passing. A reviewer who sees those two pieces separately may still ask whether the program actually uses that rule when it checks the order.

The server already checks the reference against the definition and looks up the particular step. When it finds the match, it now says so in the review question. The reviewer can then focus on whether the measurement answers the right question. A record that an order shipped within two days still leaves the arrival time unknown.

The explanation appears when the reviewer considers a proposed check and again when the reviewer considers completion. A question without a resolved rule keeps its original wording. The explanation gives no new authority to text supplied by a project. The same passing evidence is still required before a step can close.

To undo the change, revert it.

## Correct six website guides and reference pages

The configuration guide used to suggest changing settings that Instar ignores. The revised examples show how to set the usual number of sessions and the number of jobs that can run at once. They also explain why an active session may keep running past its usual time limit. You do not have to change your settings to use this documentation update.

The Threadline guide groups tools by when you can use them. The first list covers the ten standard tools. The second covers the four tools that need a persistent registry. On a phone you can read each description under its group heading without scrolling sideways. The guide also explains that the tool for requesting a secret gives you a one-time link to share.

The remaining pages describe how hooks check external actions, where to look up safety components, and how the skills follow an open standard. The Meridian case study distinguishes what the experiment tested from a separate review of outgoing messages. These edits leave the software and its permissions unchanged.

To undo the change, revert it.
