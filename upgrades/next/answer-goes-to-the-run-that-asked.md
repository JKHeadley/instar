# An answer goes to the one-time run that asked for it

## What Changed

The answer to a question of a one-time run goes to that run, whether it still works or has ended. A one-time run that is the session of a chat topic gets nothing typed into its window; the topic gets the answer after the run.

## What to Tell Your User

When your agent asks another agent something in a short run, the answer reaches the run that knows why it asked.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After an installation, a one-time run of our own test agent asks a second test agent of ours; its answer must be read by the same run, once. The cases hold: the answer waits while the run works and then resumes that run once, although nothing else ever comes; an answer after the end goes to the same run; a restart before the answer, and one between the answer and the end, lose nothing; the same answer twice is carried once; a second question of the run on the same conversation is not refused. A job is never continued: a new session gets the question and the answer. Another agent, or a sender that is not proven, never wakes the run. A later run with the same name is not taken for the one that asked. A question that was not sent, one whose answer the run read while it waited, and one of 24 hours ago are forgotten; of two sends that overlap, the one that failed takes back only itself. Two agents asked by one run: both answers reach it, one after the other, and its transcript is never open in two runs. The routes that send and receive are the real ones in the integration cases; the start of a session is simulated. The case "a run that a message of this conversation started asks on it: held, then resumed once" also passes without this repair, because holding messages for a working run came earlier (#5407). It guards both changes together and is no proof of this one.
