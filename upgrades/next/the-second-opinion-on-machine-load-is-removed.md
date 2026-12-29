# The second opinion on machine load is removed

## What Changed

The second opinion on machine load is gone, with its model questions, its summary at `/load-assessment/summary`, its setting and its paragraph in the instructions of agents. An agent that changed this paragraph itself keeps it, and the update names it.

## What to Tell Your User

Nothing changes for you. Your agent no longer asks a model for a second opinion on how busy a machine is, because nothing used the answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: whether the paragraph is gone from the instructions of updated agents, and whether an edited one was kept and named. The cases run the real update on instruction files: the delivered paragraph leaves all three files, in the form an update once added and in the form a new agent got; the paragraph after it stays whole; an edited or extended paragraph stays and is named; the paragraph of the measuring script stays. The old summary answers 404. New instructions no longer name the check.
