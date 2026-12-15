# Side-Effects Review — the serendipity capture flushes only its own patch file, never every disk

**Version / slug:** `serendipity-flush-own-file-only`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Increasing Throughput (non-author)`

**Change class:** correction — corrects: observed: the Studio main check on 3e90b23c (14 Dec, 19:15 to 19:55) and the #4723 rerun (18:40 to 19:15) failed tests/unit/serendipity-capture.test.ts patch-file cases with no finding written; the run log shows the script's `sync <patch.tmp>` left 33 s in uninterruptible disk wait while the M5 copy-off kept an external drive busy, because macOS `sync` ignores its argument and flushes every mounted volume — surface: `src/templates/scripts/serendipity-capture.sh` patch copy step

## Summary of the change

serendipity-capture.sh copied a sub-agent's patch to a .tmp file, ran `sync <file>`, then renamed it into place. On macOS `sync` flushes every mounted volume and ignores the file name, so a capture waited on whatever disk was busiest, including an external drive another job was writing. It now flushes only that .tmp file (python3 `os.fsync`; python3 is already required by the script), best effort as before, then renames as before. The comment carries the marker `serendipity-feature: per-file-flush`.

A new PostUpdateMigrator step, migrateSerendipityPerFileFlush, edits an installed copy in place: only when the file starts with the shipped header and holds the exact shipped `sync` line as a whole line exactly once (two such lines are ambiguous and left alone), it replaces that one line with the new block and leaves every other byte as it was. The earlier auth migration is unchanged.

Tests: serendipity-capture.test.ts now fails with the capture's exit code, time taken and stderr when no finding file was written, instead of a TypeError on an undefined file name, and pins that the script has no bare `sync` line; the migrator tests check that a shipped copy with a local edit keeps the edit and loses only the `sync` line (a second run changes nothing), that a copy whose `sync` line was commented out, a copy with two old lines, and a custom script which only names this file all stay byte-identical, and that the current template with its block swapped back to the old line becomes exactly the current template.

## Decision-point inventory

None. What is captured, refused or signed is unchanged.

## 1. Over-block

None: nothing new is refused.

## 2. Under-block

None: the secret scan, size limits and rate limit run before this step, unchanged.

## 3. Level-of-abstraction fit

The flush belongs to the file the script wrote, so it flushes that file only.

## 4. Signal vs authority compliance

No gate; a write-durability step.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The atomic rename still keeps a reader from seeing a partial patch; the flush only makes the content durable before the rename, as the old `sync` meant to. If python3 failed here the step is skipped (`|| true`), as a failed `sync` was before; the script already exits earlier without python3, since it builds the finding with it. On Linux the old `sync <file>` flushed that file's filesystem; the new call flushes only the file, which is what the step needs.

## 6. External surfaces

The installed `.instar/scripts/serendipity-capture.sh` on every agent.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine's agent gets the script on its own update.

## 8. Rollback cost

Revert the commit; an agent that took the new script keeps it until its next update, which is harmless.

## Migration parity

Existing agents get it on update: migrateSerendipityPerFileFlush replaces the one shipped `sync` line in place in a copy that starts with the shipped header; any other edit in that copy is kept, a script without the header or without that exact line is never touched, and a second run finds no line to replace. A copy so old that it fails the auth check is first rewritten from the template by the existing auth migration, and then already has the new block. Until an agent updates, its old script still works and still captures findings; only a patch capture can wait while some disk on that machine is busy, as it always could.

## Unverified, stated plainly

The new flush was run by hand on the Studio (about 20 ms); the full script under a busy external drive is not reproduced here; the test pins the step instead.

## Seen before

- **Searched:** earlier records on serendipity-capture and test timing.
- **Found:** 2026-12-11, stop-gate-and-capture-test-timing widened this test's deadline with the shared load-scaled wait, treating the failures as machine load.
- **Differs:** that widened the wait; this removes what the capture was waiting on, a flush of every disk.

## Conclusion

A finding capture no longer waits on unrelated disks, and the test says why when a capture writes nothing.

## Second-pass review

**Reviewer:** Increasing Throughput (non-author), 14 Dec 2026: CONCUR on v4, static, after three holds on the update step, each fixed: no wholesale overwrite of a script that only names this file, a commented-out line is not matched, and two adjacent old lines are left alone. The first and last match positions find a second line that shares the newline; a single whole line under the shipped header is replaced once and the surrounding text is kept. The per-file flush itself was sound from the first read.
