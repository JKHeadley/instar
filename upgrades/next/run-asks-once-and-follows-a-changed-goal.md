# A run asks for one clear thing, sends no lists of files, and follows a changed goal

## What Changed

A long run no longer sends you lists of file names. If it needs you, you get one message with the one thing it needs. If it ends and something is still open, it says so in one sentence. If you change the goal in the conversation, the run is judged by the new one.

## What to Tell Your User

Answer the one question a run asks you. If you want something else than at the beginning, just say so in the conversation; the agent registers the new goal with your message.

## Summary of New Capabilities

When the person changes the goal of a running autonomous run, the agent registers the new goal with `POST /autonomous/TOPIC_ID/condition`, giving the new goal and the number of the person's message.

## Evidence

To be looked at after the installation: no message of a run to a person holds a list of files. For fourteen days the refusals of a changed goal on a machine that does not receive the messages of the conversation are counted in the log; if there is one, that case gets its own change. Through the real routes: a goal is changed on a message the server received from the person, and from then on the judge sees the new goal, the earlier one and the person's words. A message of somebody else, a passed-on message, one from before the run and a second use of the same message are refused and change nothing. A bare yes does not hide the earlier goal: the judge is told that the goal before it still counts. The end time stays. A file that is older than the run and a missing older file are no longer counted, a new one still is. The stop message names one need, is cut at a word and keeps its link whole. A run that ends with open work gives the person one sentence with a number and no path, in place of its usual last line; with nothing open, after a stop by the person and beside the message of a stuck run there is none; reported twice it is said once. The three hours by day, the night, a paused run and a run without a session are tried with a clock in the test.
