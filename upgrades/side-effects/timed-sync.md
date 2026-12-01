# Side-effects review: timedSync (CMT-2098)

Date: 30 November 2026. Author: echo (Scaling the Test Line). Design and review: Engine. Tier 2. Spec: `docs/specs/timed-sync.md`. ELI16: `docs/specs/timed-sync.eli16.md`. Base: main with #4159, #4020 and #4165.

## Summary of the change
`timedSync` around eighteen calls in fourteen files; the recorder's limits, start line, fault count and warnings; a bench script; tests. The spec's failure table is the contract.

## Decision-point inventory
None is added or modified, and nothing reads the log to decide (docs/signal-vs-authority.md). Pass-through: lease evaluation, test-slot status, stuck-input checks, commitment and archive saves, message lookups. Each runs the same statements in the same order, with the same result and the same exception.

## 1. Over-block
Blocks nothing. In `timedSync` a throwing clock, stack formatter, writer or foreign recorder never reaches the caller. The child-process wrapper's clock reads, unguarded in #4159, are guarded the same way. A console that throws reaches neither the write chain nor the boot.

## 2. Under-block
Misses slow work outside the listed places, many short calls, a call cut off by a kill, worker threads, and anything before startServer installs it. No line means unknown.

## 3. Level-of-abstraction fit
The timer in a leaf file that imports nothing; the recording in SyncCallRecorder.ts beside the child-process wrapper: one emit, one write chain, one file, one switch.

## 4. Signal vs authority compliance
Signal only.

## 4b. Judgment-point check
None.

## 5. Interactions
- Nested places, and a place that starts a recorded child process, are reported at each level.
- A cap and a waiting ceiling for each kind; the drop count is the process's, shared, and on every line.
- One instance per process, shared by a `Symbol.for` key; an object there without the recorder's methods counts as none.
- `src/monitoring/timedSync.ts`, which imports nothing, joins Local Verify's verifierVersion import graph through hostTestRunnerSemaphore.ts, and this rolls that version once. The recorder itself does not join it (a test pins that), so later edits to the recorder do not.
- Two servers on one log (a handover): each can rotate it, so the previous file can be replaced twice in a row. Nothing is read back or rewritten.
- `src/data/feature-ladders.json` gains a finished entry, monitoring.syncCallRecorder.
- Moved bodies (`...Untimed`) are private and reached only through their wrapper (source test). HostTestRunnerSemaphore.status() is emitted as `any` in declarations; the class is not exported.

## 6. External surfaces
New values in an existing local log: fn `fs` and `recorder`, the label in `cmd`, `faults`, `pid`; `dropped` becomes the process's count so far. Three console warnings. A function name made at run time is written as `(other)`. Never arguments, paths or content. The awareness note is updated and reaches every agent on update.

## 6b. Operator-surface quality
Not applicable: no operator surface.

## 6c. Delight the user
Not applicable.

## 7. Multi-machine posture
Machine-local by design: the log describes one process on one machine's disk and processor.

## 8. Rollback cost
The switch turns off the whole recorder at the next start. A revert has no state or migration; written lines stay (the `.1` file too) and verifierVersion rolls again.

## Class-Closure Declaration
Not applicable: no class of defect is claimed closed.

## Conclusion
A passthrough with a bounded, visible recorder. Ships when the cost gate in the spec is met.

## Second-pass review
A Tier 2 reader concurred on an earlier version (commit be3a5dc50, never pushed). Round 1 of the spec review then found the hung-append, silent-failure and unused-site faults that this version fixes. Rounds 2 and 3 found a warning that could end the server, a trim that could reread a growing file, an unguarded child-process clock and run-time names in `caller`; each is fixed and tested.

**Reviewer:** independent reviewer subagent, fresh, at Tier 2; the verdict naming the exact tree is on the pull request, because writing it here would change the tree.
