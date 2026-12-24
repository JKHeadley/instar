# Side-Effects Review — The freeze log names memory cleaning

**Version / slug:** `group-freeze-log-gc-pause`

**Change class:** correction — corrects: observed: between 10:31 and 11:39 Pacific on 23 December 2026, 94 of 165 server freezes, 169 seconds, had no named step for even half of their time, and a pause of the runtime's memory cleaning has no name in this log — surface: the freeze log names a memory-cleaning pause "garbage collection"

## Three questions

1. **Harm removed, and how often:** on 23 December 2026, between 10:31 and 11:39 Pacific, 94 of 165 freezes (169 seconds) had no named step that covers half of their time. Nobody can repair a freeze whose cause has no name. One possible cause, a pause in which the runtime cleans its memory, could not appear in the log at all.
2. **Smallest change:** each such pause is noted as one more named step, in the record that exists. No setting does this. The runtime can print its pauses, but only after a restart with a start option and in a log of its own that is not matched to the freezes.
3. **Left out on purpose:** new fields in the line and on `/health`, the size of the heap, the sum of many short pauses, and any change to how memory is used. An earlier, larger draft of 15 December had the fields; it never landed.

## What is known and what is inferred

- Known: the numbers above, from the server's list of freezes. A trial on Node 24 with real cleaning pauses named the pause with most of the freeze's time in 36 of 36 freezes, and in 12 of 12 when the five-second check fell due in the middle of the pause.
- Not known: how many of the 94 were memory cleaning. This change is what shows it.
- Known limit: one pause counts by itself. Many short pauses in one freeze are not added up. A named step that contains a cleaning pause is longer than the pause and keeps its own name.
- Known limit, older than this change: when the check falls due in the first 20 milliseconds of a freeze, the freeze can be counted in the next window without its step.

## What changes

A freeze that was mostly one cleaning pause is written as `longest span garbage collection <ms> ms`. Everything else in the log stays as it is.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The module that names the steps gets one more step. The gauge that reads them starts and stops the watch.

## 4. Signal vs authority compliance

A record only. Nothing acts on it.

## 4b. Judgment-point check

No judgment: a duration given by the runtime.

## 5. Interactions

The hour summary in the change on the same file that waits before this one counts steps by name, so it shows the cleaning pauses without a further change; the two join without a conflict. The runtime reports a pause only after it has ended; the watch adds a comparison of two numbers per pause. The text that tells agents about this log is not changed here, because the other change rewrites the same line; the step's name says what it is.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

The cause of a slow server is found sooner.

## Self-action
unbounded-self-action: no new loop, timer or retry; the watch is told by the runtime and stops with the gauge.

## Simplest robust route
simplestRobustRoute: this is it. The larger draft needed new fields in three places for the same answer.

## 7. Multi-machine posture
machine-local BY DESIGN: it describes the server of its own machine.

## Team posture
No person's content is stored or shown: step names are route patterns without ids.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the freeze record, its tests, and earlier work on unnamed freezes
- **Found:** a draft of 15 December 2026 that added the window's cleaning time and the heap size to each line; it was read and tested and did not land
- **Differs:** this change uses the step name that exists and adds no field.

## Second-pass review

**Reviewer:** Machine Stewardship (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
