# The merge line's self-check now counts every second try

## What happened

The agent keeps small models of the things it does over and over, and a test runs each model under endless refusals to prove the repetition stops by itself. One model covers how often the test line asks the merge watcher to merge a change that passed its tests. That model said a refused change is never offered again, so it allowed one ask per change.

That stopped being true some time ago. A passed change is offered again after a failed read or when the merger was not ready, up to three times from one shared allowance. Since #4921 it is also offered once more when main moved just before the hand-off. The test kept passing, but it was checking a version of the hand-off that no longer exists.

## What changes

The model now walks through every one of those paths and uses the real limits from the hand-off code instead of copies. For one change, in one run of the server, the worst case is five asks: the first, three from the shared allowance, and one after main moved. Across the three changes the model drives, it is seven. A restart clears the allowance, and a change restored after a restart starts a new chain with the same limit. Nothing the agent does at runtime changes.

## How we know it works

The model's numbers come from the code's own constants, so if the allowance changes, the bound moves with it. The proof of the limits themselves stays in the hand-off's own tests; this model only checks that they add up to a fixed number.
