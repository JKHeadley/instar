# Side-Effects Review — A Result That Arrives Late From a Helper Machine Still Counts

**Version / slug:** `group-late-helper-result-counts`
**Change class:** correction — corrects: observed: on 1 January 2027 our fastest test computer lost only its internet connection, finished a test run all the same, and its result was thrown away when it came back — surface: the test line after a helper machine was silent for a while

## What this change holds

Harm. Our fastest test computer lost its internet connection for a short time. It went on testing and finished. Its result was thrown away, and the same change was tested a second time from the start while others waited.
Smallest change. The run on the silent machine is no longer cancelled when its change is taken back. Once a minute it is asked for. If its result comes before the second run has ended, it goes through the same checks as every other result, and the second run stops.
Left out. Waiting longer for a silent machine, keeping the memory of such a run through a restart, and runs that belong to a pair: all three stay as they were.

## Decision points

One: whether the result of a run that was taken back still counts. It counts when it passes every check of an ordinary result, main is still the commit it was tested on (or only certified releases came after it), and the repeat has no result of its own yet.

## Over-block and under-block

Over-reach: after the repeat was stopped the result is fetched a second time; if the connection fails exactly then, it is asked for again at every poll for ten minutes, and only after that is the change tested again from the start. Under-reach: after a restart of the coordinator, or after another change has landed, a late result is not used, and the change is tested again as before.

## Failure modes

The machine stays silent: the repeat runs to its end, as before, and the question ends at the run bound of that attempt. The late result fails a check: it is dropped and the repeat goes on. The machine does not know the run, or it ended with an error: nothing is taken, and the change may be handed to that machine again. Both end in the same moment: the repeat that already wrote its result is left alone, and only one of the two is recorded.

## Self-action

One existing question, for the result of a run on a peer, is asked further after the change was taken back: once per poll interval, at the longest until the run bound of that attempt. One existing action, the stop of a stale run here, gets one more cause.

## Class-Closure Declaration

`unbounded-self-action`: guard, one question per poll interval for one known run, at the longest until its run bound, and only its own repeat can be stopped (tests/unit/localVerify/peerWorksThroughRestart.test.ts).

## Signal vs authority

No check becomes weaker and no second way to take a result is added: the change gets its old reservation back, and the ordinary poll imports the result with every check of sender, signature, head, base, verifier, policy, lease and limits. A red late result counts as red.

## Multi-machine posture

machine-local BY DESIGN: only the machine that holds the lead asks, and it keeps the runs it took back in memory. A new leader or a restarted one does not know them and tests the change again, as before. The peer needs no new version: the question for a result is the one it already answers.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the spec of the take-back, every place that ends a run on a peer, the import of a peer's result, the replacement of a stale run, and the open changes of our own to the same file.
- **Found:** the take-back excluded late results on purpose, so that a change could never get two results. The replacement of a stale run already stops exactly one run here in a safe order.
- **Differs:** the exclusion is replaced by a rule for which of the two counts. Both existing ways, the ordinary import and the replacement, are used as they are.

## Constitutional review

One run on 1 January 2027: five findings, each answered.
- **No Unbounded Loops** (one question a minute, no growing pauses): the question ends at the run bound of the attempt, so it is asked some dozens of times at most, and only for a run that was accepted. It is one small request beside the ordinary round, never waited for. Growing pauses would take away what this change is for: a result that is fetched later than necessary lets the repeat run on for nothing.
- **Judgment Within Floors** (ten minutes of waiting after a failed second fetch): this is the existing limit of the take-back, not a new one. In these ten minutes the result is asked for again at every poll, and it counts as soon as it arrives. Only after ten minutes of silence is the change tested again. The paper says so.
- **Always a Multi-Machine Entity** (the memory of such runs is lost with a restart or a new leader): on purpose, as before this change. A new leader tests the change again, which is safe and costs one run. Keeping the run in the saved queue would let two machines believe that a late result is theirs, and it would need a new field in a file that older versions read.
- **Zero-Failure** (two results for the same code that contradict each other): the one that counts is recorded whole, with every failed case, and a red one is never dropped for a later green one: whichever result is there first counts. That a second one came and was not used stands in the log with its reason. Two results in the same moment are rare, and before this change the late one was not looked at at all.
- **An Instar Agent Always Serves a Team** (who sees and may use late results): unchanged and without a choice for a person. Only the machine that holds the lead asks, only the peer it is paired with answers, and the record lies where every record of a test run lies.

## Second-pass review

**simplestRobustRoute** Outcome: a finished result is used although its machine was silent for a while. Failure prevented: the same change is tested twice while others wait. Simpler route: wait longer before the change is taken back; it fails because a machine that is really gone would then hold its change longer. Guard: the cases with a success, a failure, a landing in between, a refused result and both ends in the same moment.

**Reviewer:** A second session, which did not write this change, read it on 1 January 2027 against the program, in three rounds. The first time it sent it back: when a run joins a pair just as its machine falls silent, it keeps its reservation, and the change would then have cancelled a run that was still valid. The second form had a rule for this, but its new case built the wrong moment and failed on both forms. The third form asks only whether the reservation still stands, and the case now builds exactly that moment. Then CODE PASS on 705a4702.

The reader also asked for one sentence in the document: after the repeat has been stopped, the result is fetched a second time, and if the connection fails just then, the change waits up to ten minutes and is tested again.
