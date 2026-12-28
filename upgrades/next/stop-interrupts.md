# A stop that a model only suspects interrupts the session and no longer ends it

## What Changed

Before: "Two walls of the shed are still wet. Please stop painting. Write a list first" ended the session. After: its running step is interrupted, and it gets these words with the sentence "This may be a stop. Read it first; if it is one, stop. If it is not, answer it and go on with your work." The message "stop" still ends the session at once.

## What to Tell Your User

Only a plain "stop" ends my session now. If you write something like "please stop painting, write a list first", I pause, read all of it and do what you mean.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A message that is not an exact stop command is judged by a model, which sees that one message without the conversation around it. If it took the message for a stop, the session was ended and the message was not handed over. An instruction such as "please stop painting, write a list first" was answered with "Session terminated". In the case that was seen the first judge was undecided, a second model settled it with yes, and that alone was enough. New cases on every way in: Telegram through both processes, Slack, the app, Slack from the app, and an app conversation on another machine. Each proves that the session lives, its step is interrupted and the message arrives whole. Four older cases expected a judged stop to end the session; they now expect the interruption. Joined with main of 2026-12-28, no case fails: 186 test files with 3460 cases that pass on a Mac. Three speech cases were skipped, as on every machine of ours. Without the change exactly the sixteen new and changed cases fail, each on its own check. Types of the whole program are green, and all 58 lint rules pass. The judge is a stand-in in these cases, so they do not prove how well a model recognises a stop. A trial with a test agent through the real Telegram follows after installation.
