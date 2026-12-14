# Two developer commands get their guide entries

## What this change is

Instar checks that its commands are described somewhere in its public documentation. For commands, at least 60% must be described. Two developer commands were added recently without a guide entry: one opens a pull request from a session that works on a tracked project, and one measures which code a busy node process is spending its time in. That pushed the share of described commands down to 59%, so the documentation coverage check on the main branch turned red, and every pull request showed that red check even though it had not caused it.

## What already exists

The contributor checks guide already describes the other developer commands, such as the one that runs lint before a pull request and the one that prints the exact failing tests of a red pull request. The coverage check and its 60% floor already exist and do not change.

## What is new

Two short sections in that same guide. The first says how to open a pull request from a project session and that a failure to link the pull request to the project never undoes the push or the pull request. The second says how to profile a hot node process, and warns never to run it on a live agent server, because it leaves a local inspector port open until that process restarts.

## Safeguards

This is text only. No code, setting or check changes. The new text was compared with the two commands' source so it says what they actually do.

## What a reader needs to decide

Nothing beyond whether the two descriptions are accurate. With them, the coverage check reads 61% for commands and passes.
