# Review of batched journal recovery

**Change class:** correction — corrects: observed: on 25 December 2026 an 80 MB synthetic journal left a replacement database empty — surface: memory recovery after database damage

## Summary of the change

1. **Harm.** One installation’s journal held 78.8 MB and grew by about 63 MB in 30 days. Its 77,450 entries could not return automatically after damage with a 50 MiB limit. Increasing the limit alone would stop all other work during replay.
2. **Smallest change.** The server restores a fresh database by reading the journal line by line, reuses the existing replay code for 256 records at a time, and yields after each full batch. One transaction preserves the order of records without committing partial batches. Existing full-text triggers index the recovered rows. No second index rebuild is needed.
3. **Left out.** No journal compaction, new service, worker or queue. Manual imports keep their existing behavior. The server still waits for recovery before making this memory available.

## Decision points

When a journal reaches 80 percent of a positive limit, the server warns once per memory instance on opening or appending to the journal. Automatic recovery runs through the limit, including equality. Above it the journal stays intact, but a damaged database starts empty. A zero limit preserves the existing unlimited behavior. A retry after an interruption uses the same size check.

## Seen before

With the old synchronous reader an 80 MB manual recovery took 5.94 seconds. The 200 MiB trial took 21.7 seconds in all when alone (scr-js849measure-ed2b0777). With a type check alongside, opening the damaged database alone took 44.1 seconds and the process reached 954 MiB (scr-js849show-97a51fe1). The latter trial deliberately used a failing final assertion to expose the figures after the counts were checked.

The batched trial on synthetic data (scr-js872trial-1d8336bf, 6a432725 joined with 003d80f5) recovered 203,030 entities and 194,282 links. Search also worked. Recovery took 18.291 seconds and peak process memory was 216 MiB. A timer sampled 1,232 times including the final interval, with a longest gap of 1.010 seconds. Other builds and type checks were absent. The different loads rule out a direct speed comparison. These are measurements of the trial, not worst-case guarantees.

## Side-effects questions

1. **Over-block.** While restoring, local callers cannot use a partly filled graph. The server awaits open, and the event loop runs other work between batches. During startup the supervisor allows ten minutes. On the installation checked, the watchdog and installer allow 30 seconds of startup silence.
2. **Under-block.** Incremental recovery skips unreadable records with a warning. A full manual check still refuses an incomplete journal. The size warning is advisory and needs someone to read the log.
3. **Level of abstraction.** SemanticMemory owns recovery and the warning. The settings comment describes the default and zero behavior.
4. **Signal vs authority.** A warning never changes memory. A committed marker identifies an unfinished restore. Completion clears that marker in the same transaction as the restored rows.
5. **Interactions.** SQLite rolls back the entire transaction on interruption. Local callers are protected by the database path during recovery, and SQLite holds the write lock. The journal is read only.
6. **External surfaces.** No new route. For a manual restore, preserve copies, pause writes and send POST /semantic/rebuild with `{"full":false}`. Check counts before resuming writes.
7. **Multi-machine posture.** All recovery stays local. An explicit limit still takes precedence.
8. **Rollback cost.** Reverting restores the previous size limit. An older version may treat a database left marked -1 by an interruption as complete and leave it empty. The journal survives. Restore it using the explicit incremental request above.

## Framework generalization

The same code works on every installation. At the measured growth rate, 200 MiB gives about two months of room. The warning leaves about 20 days at that rate.

## 6c. Delight the user

A healthy server can report the approaching limit ahead of damage. No screen changes.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new scheduled work or self-triggered loop.

## Second-pass review

**Reviewer:** Ladder Operations reviewed the draft by inspection. The reviewer asked for a test that observes a timer between batches and for rollback instructions covering an interrupted restore. Both are included.

## Tests

Against main 0c5eadbc with the imported-memory fix, the interruption case and four warning cases failed (scr-jm872red-22b9870e). With the repair, all 25 cases passed (scr-jm872trial-e796b791). Closing the database after a batch simulated interruption. It left zero entities and the pending marker, then a fresh open restored all 513. A separate case recovered the records around an unreadable middle line and a cut final line. The timer assertion was added after that trial.

## Constitution check

One review checked 112 standards and raised two concerns.

**No Manual Work.** The server now recovers the observed 78.8 MB journal automatically after damage. It also retries an interrupted restore on its next start. Above the configured limit, manual recovery remains necessary. The advance warning gives the owner time to increase the limit while the database is healthy. The journal stays intact. The server cannot assume it has permission to exceed an explicit resource limit.

**Judgment Within Floors.** The 200 MiB default is the largest journal tested here. The 256-line batches allowed a timer to run during recovery, with a longest measured gap of 1.01 seconds. This is a measurement on one installation. At its observed growth rate the 80 percent warning leaves about 20 days. The size limit is configurable and zero removes it. Batch size and warning level affect scheduling and notice only. Neither discards records.

## Documentation

After the constitution check, Ladder Operations requested corrections to `docs/specs/SEMANTIC-MEMORY-CORRUPTION-RECOVERY-SPEC.md` and `docs/specs/SEMANTIC-MEMORY-CORRUPTION-RECOVERY-SPEC.eli16.md`. Both now describe the 200 MiB default, the warning at 80 percent, the wait for a complete restore and preservation of a damaged file if renaming fails. No execution or test code changed after review.
