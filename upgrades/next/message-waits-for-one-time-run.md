# A message for a one-time run waits until the run has ended

## What Changed

A message from another agent is no longer typed into a one-time run. It waits for the end of the run and then starts the conversation once, together with everything else that waited. A message that is only queued is no longer called delivered.

## What to Tell Your User

If another agent writes twice in a row, the second message is no longer lost while the first is still being worked on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After an installation, a second message to a conversation of our own test agent whose one-time run is still working must be answered after that run, once. The cases hold: nothing is typed while a one-time run works; three messages go out in one start, in their order; a restart of the server in between loses nothing; the same message sent again while it waits is carried once; a run that ends while the message is being written down still leads to one start; a refused start keeps the messages in one place only; a run whose end nobody sees is noticed by its missing window. Texts with different trust never share one start. The look at the waiting messages runs only while there are any. A file that cannot be read is kept aside and reported, never written over. A message that arrives while the waiting ones are being started is not lost, whether that start is approved or refused. Of several waiting messages only those over 24 hours stop waiting, also when one of them passes that age during the start. With two conversations, each is read anew before anything is done with it. A control run with the source from before these repairs fails exactly these cases. One case uses the real start records and shows that a kept-alive session is not taken for a one-time run. The terminal is simulated in all cases; no live session was used.
