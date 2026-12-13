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
- Main gained `measureSyncFs` (named existsSync/statSync checks over a fixed 250 ms, with callback, path category and a redacted two-segment path tail) on the old recorder while this was open. The 2026-12-09 merge keeps its API, callers, record fields and threshold, and routes it through this recorder's `emit`, counted with `timedSync` lines as the 'timed' kind, so it now shares that kind's cap, waiting ceiling, rotation and the `pid`/`faults` fields. It now lives in the leaf `src/monitoring/timedSync.ts` (the recorder re-exports it), and main's four callers (AgentRegistry, StateManager, TopicResumeMap, MessageStore) import it from there, so no timed place or Local Verify root pulls the recorder into its import graph (the leaf-only test; the second Mini screen caught MessageStore pulling it into TelegramAdapter's graph). It reaches the installed recorder through the same shared instance as `timedSync`; a recorder copy without `measureFs` counts as none and the check runs unrecorded.
- Boot order: main added the Antigravity default restore and spawn-gate arming ahead of the recorder install in startServer. The merge puts the install back as the first statement after loadConfig, as its comment and wiring test require, so those boot steps' synchronous calls are covered too. They still run before the scheduler and Telegram start (their own ordering test).
- `CoherenceJournal.readTailTolerant` gained a `checkIo` argument on main; the timed wrapper passes it to the moved body (the first Mini screen caught the merge dropping it). Every other moved body's parameters were checked against main and match.
- Moved bodies (`...Untimed`) are private and reached only through their wrapper (source test). HostTestRunnerSemaphore.status() is emitted as `any` in declarations; the class is not exported.

## 6. External surfaces
New values in an existing local log: fn `fs` and `recorder`, the label in `cmd`, `faults`, `pid`; `dropped` becomes the process's count so far. Three console warnings. A function name made at run time is written as `(other)`. Never arguments, paths or content from this change; the only path text in the log remains main's redacted `pathTail` on `measureSyncFs` lines, unchanged by the merge. The awareness note is updated and reaches every agent on update.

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

Harm pass on the 2026-12-09 main merge (b0631fbd9): a fresh non-author reviewer subagent (Sonnet) read the resolution and concurred with nits: no harm; main's measureFs test traced green; privacy unchanged (only main's redacted pathTail); nits are that measureFs now shares the 'timed' cap with timedSync and that `dropped` is cumulative per process, both intended.

Split from #4478 on 2026-12-09, per the Chief of Staff (c53a9cb5, 57bbc42d): the Chrome sign-in page-ready change left as its own car, and this pull request is timedSync only. The same commits were re-picked onto 665094ea8 and then merged with main 2cbdf10df. The one conflict was in `src/messaging/MessageStore.ts`, the `measureSyncFs` import: main #4503 removed its last use there, so main's side was taken, and the `MessageStore.get` timer stays. No other code changed. #4478's Studio run failed two unit files that import no changed module (native-capture-receiver and telegram-origin/lease-freshness-lapse). Both are rerun on this head before it is handed over.

Merge of main 9c73cc01 (2026-12-10). Main #4504 added an optional `stopAfter` parameter to `readTailTolerant` in CoherenceJournal.ts. The textual merge was clean, but this change had split that function into a timed wrapper and an untimed body, so the new parameter was not passed to the body and tsc failed (TS2304 `stopAfter`, the #4513 build failure). The fix passes `stopAfter` through the wrapper to the body, so the early stop behaves as main intends. After the fix, tsc passes, and so do journal-serve-early-stop, coherence-journal-tail-equivalence, timed-sync and SyncCallRecorder: 4 files, 58/58 tests.

**Reviewer:** independent reviewer subagent, fresh, at Tier 2; the verdict naming the exact tree is on the pull request, because writing it here would change the tree.
