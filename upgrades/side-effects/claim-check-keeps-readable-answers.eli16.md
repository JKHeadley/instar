# The claim check keeps readable answers, and three unused parts are gone

**Change class:** correction — corrects: observed: 79 answers in the 7 days to 24 December 2026 were thrown away for one unreadable field (41 for the kind of action, 38 for corroboration), and those replies were not checked — surface: the check of completion claims in outgoing replies

These four small changes share no file and are tested together.

When an agent writes that something is done, a second look compares that sentence with what really happened. For this a model puts labels on the parts of the reply. If one label held a word that was not on the list, the whole answer was thrown away, and nothing in that reply was checked. This happened 79 times in one week on one machine. Now only the odd field is set aside: it counts as proving nothing, and the rest of the reply is still compared.

The other three changes remove code that was written in May and June and never connected: a message at the end of a project round, a first way of starting a sign-in on another machine, and a sender for the comparison of two feedback systems. The program does the first two jobs in another way today. Every full test run still read, compiled and tested these files, so they looked as if they were in use.

For people who use the program nothing they can see changes. There is nothing to set.

## One unreadable field does not void the whole answer

When your agent writes "I deployed it" or "the message is sent", a small check looks whether that is true. A model first marks which sentences are claims and what kind of action each one names. After that, plain code compares each claim with what the agent really did in that turn.

The model answers with a short form: a label, a kind of action from a fixed list, and a yes or no. Sometimes it writes a word that is not on the list, for example "released" where the list has "deployed". Until today the whole answer was thrown away for that one word. No claim of the reply was checked, not even those the model had marked correctly. That happened 79 times in the last seven days on one machine.

Now the odd word alone is set aside. The claim it belongs to counts as "kind unknown, nothing proven". Such a claim is never treated as proven, and it never raises an alarm. All other claims in the same reply are compared as usual.

Two things stay as strict as they were: an answer whose label or sentence number makes no sense is still dropped, and so is one that does not say to which turn a claim belongs.

## The unused message at the end of a project round is gone

In May a part was written that should send you one message whenever a round of work on a project was finished. The part that was to use it was never connected, so it never sent anything. Today project updates and a daily note tell you the same.

How can one be sure that nothing needs it? Two different searches were made. The first followed every connection between files, starting from the places where the program really begins. These files are not reached from any of them. The second searched for their names everywhere: in the program, in the scripts and in the documents. Only their own tests use them. The work is done elsewhere today, and that part was looked at too.

Unused code is not harmless. Everybody who reads this part of the program has to find out again that it does nothing. It is compiled and tested in every full run, and a later change can be steered by it in the wrong direction.

Nothing you can see changes. If it is ever needed again, it can be taken back from the history with one command.

## The first, unused chain for a sign-in on another machine is gone

When you allow one of your accounts to be used on another of your machines, that machine starts the sign-in by itself. In June a first version of this was written and never connected. A second version was built into the server and does the work today.

How can one be sure that nothing needs it? Two different searches were made. The first followed every connection between files, starting from the places where the program really begins. These files are not reached from any of them. The second searched for their names everywhere: in the program, in the scripts and in the documents. Only their own tests use them. The work is done elsewhere today, and that part was looked at too.

Unused code is not harmless. Everybody who reads this part of the program has to find out again that it does nothing. It is compiled and tested in every full run, and a later change can be steered by it in the wrong direction.

Nothing you can see changes. If it is ever needed again, it can be taken back from the history with one command.

## The unused sender of a feedback comparison is gone

Feedback about the agent is moving from an old system to a new one. To see whether both come to the same result, one side was to send its results to the other. Two parts were written for that and never used, because the comparison was solved more simply: the server reads both sides and compares them itself.

How can one be sure that nothing needs it? Two different searches were made. The first followed every connection between files, starting from the places where the program really begins. These files are not reached from any of them. The second searched for their names everywhere: in the program, in the scripts and in the documents. Only their own tests use them. The work is done elsewhere today, and that part was looked at too.

Unused code is not harmless. Everybody who reads this part of the program has to find out again that it does nothing. It is compiled and tested in every full run, and a later change can be steered by it in the wrong direction.

Nothing you can see changes. If it is ever needed again, it can be taken back from the history with one command.
