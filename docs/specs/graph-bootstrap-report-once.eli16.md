# Conversations Start-up Warning, Once Per Cause — Plain-English Overview

> The one-line version: a Conversations warning that repeated every few seconds now appears once per cause and machine every 15 minutes, names the machine, and a boot warning now says why it failed.

## The problem in one breath

When the agent's machines start the shared conversation graph, the lead machine asks every paired machine for the graph's signed record. If a machine does not answer, refuses, or sends a record that does not check out, it records a warning naming that check as failed, and unless another machine supplied a usable record it waits rather than start a rival graph. It recorded that warning for every failing machine on every round (on 28 November, two machines every 18 seconds or so), so the agent's recent-warnings list (the last 100 kept on disk) held almost nothing else and other problems were hidden. It also never said which machine was not answering. Separately, a machine whose own graph fails to restore at boot recorded a warning that dropped the reason.

## What already exists

- **The warning list**: the last 100 internal warnings, read by the agent and its jobs to spot trouble.
- **The graph start-up check**: asks the machines in the graph's list (every paired machine before a graph exists) for the shared graph's record; a usable record from one machine is enough, and otherwise sync waits. This behaviour does not change.

## What this adds

The warning is recorded once per machine every 15 minutes (separately for a machine that refuses and one that simply does not confirm), and its text names the machine. Other Conversations warnings are not throttled. The boot restore warning now carries the error code it used to drop when it is one of the graph's own fixed codes; anything else reads "unrecognized-error".

## The safeguards

- Nothing about how sync decides changes: only how often the warning is written, and what it says.
- The list of remembered warnings is bounded to 256 entries, so a flood of different machines cannot grow memory; past that the oldest is forgotten and may be written again early.
- The 15 minutes are measured on a clock that does not move when the computer's time is changed.
- Only one of the graph's own fixed error codes is copied into the boot warning; anything else is written as "unrecognized-error".
