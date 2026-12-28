# A request closes by an opened proof

## What Changed

A request in the request record also closes when a session that did not do the work has opened the proof of every part of it. It then says who checked it and that the person has not confirmed it yet. A later word of the person opens it again. Lasting rules can be marked as rules instead of staying open as tasks.

## What to Tell Your User

Finished things now leave the list of what I still owe you, also when no program can measure them. I say who checked them, and one word from you opens a request again.

## Summary of New Capabilities

A session can write opened proofs into `.instar/state/intent-alignment/checked-proofs.json`; the nightly review reads them.

## Evidence

Seven new cases in the existing test file of the review and one in the existing end to end file. A request closes without a model, says who checked it, and stands in the summary of that day. Eleven entries that break one rule each close nothing: a part unfinished, a proof too old, from the future or without a time, our own record as proof, no parts, the reader who did the work, no reader, no worker, an unknown verdict. A missing, broken or switched-off file closes nothing and reopens nothing; an entry taken out reopens the request with its old date. A later word of the owner opens it whatever the file says. A lasting rule is never done. End to end, the server that was started reads the file from its own folder. A message that was read late, a request merged into it and a later promise of further work each open it again. On the old code six of the eight fail; the two others guard what must never happen.
