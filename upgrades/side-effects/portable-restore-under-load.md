# Side-Effects Review — portable job import: a failed apply always restores or withholds

**Version / slug:** `portable-restore-under-load`
**Date:** `2026-12-13`
**Author:** `Echo (Version Compatibility)`
**Second-pass reviewer:** `Small Failures (owner of the flaky-test class), non-author`
**Change class:** correction — corrects: observed: on 13 Dec 2026 (#4680, M5) and 5 Dec 2026 (#4303, M5) job-portable-bundle failed in full runs because a failed portable import left the owned file holding the new bytes; read from the code, a forward write whose 3 s helper is stopped after its rename never enters the rollback list, so rollback reports complete and the file stays changed with no warning, and a restore that loses to load is never retried — surface: JobPortableSync approved-import apply and rollback

## Summary of the change

`JobPortableSync.installFenced` writes an approved job's files one by one through the python helper (`JobPortableFs.ts`, spawnSync, 3 s limit per call), then commits the journal. On any error it rolls back the files on its `changed` list. Three changes:

1. Before each forward write it reads the current bytes (`portableReadIfPresent`: absent is null, any other refusal throws and aborts the install before the write).
2. A forward write that throws goes on the rollback list as `uncertain`, with those bytes. On rollback, an uncertain file is restored only if it now hashes to the new bytes. Absent or any other content is not this install's, and is left alone.
3. A created file that is already gone counts as restored (an earlier attempt may have unlinked it and been stopped before replying). Each restore is tried up to 3 times. No new attempt starts after 10 s from the start of the rollback. Every attempt is the existing hash-checked helper call (`portableWrite` with expectedOld = the new hash, or `portableRemoveIfHash`), so a file changed by someone else is never overwritten.

A file that still is not restored keeps today's behaviour: the job stays pending and withheld, and the warning names the file.

The per-call limit stays 3 s. The call is synchronous inside the server process (built in `src/server/routes.ts`), so a longer limit would block every route, Telegram and health for that long (Small Failures, 17:03).

**Cause status:** read from the code, not proven on a failing run. Neither failing run's helper error was captured. #4685 now logs restore errors by name, and the next failure will say which call lost. What is shown: with a stub python3 that stops the helper right after its rename, main 0132ab83 leaves the file changed, with no warning and the rollback reported complete, for both an updated and a created file. The fix restores both. With a stub that fails a restore once, main leaves the file changed; the fix ends restored. With a stub that fails every restore, the fix makes 3 attempts and then withholds and warns.

## Decision-point inventory

- Rollback completeness in `installFenced`: it decides whether the journal is put back and the apply latch removed (job usable) or left pending (job withheld). Changed only so that "complete" is no longer claimed while a file this install may have written is unrestored.

## 1. Over-block

- A forward write that failed without writing anything is now on the rollback list. Its restore is a read that finds the old bytes and does nothing, so there is no new refusal.
- The pre-read refuses a file the helper cannot read (over 256 KB, not a regular file, a symlink). The forward write already refused all of these, so no new refusal.
- A restore that fails 3 times is withheld, the same as a restore that failed once today.

## 2. Under-block

- If the pre-read helper is itself stopped, the install aborts before that file's write: safe.
- If the process dies outright between rename and reply (power loss, server kill), this in-process rollback never runs. The pending journal and apply latch from before this change still make the loader refuse the job, which is unchanged.
- A restore can still lose every attempt for 10 s under extreme load. Then the job is withheld and warned, never cleared.

## 3. Level-of-abstraction fit

The rollback list lives in `installFenced`, so that is where "maybe written" belongs. The helper stays a single-file, hash-checked primitive. Making the helper async would allow long waits without blocking the server, but that is a larger change and is not needed for correctness here.

## 4. Signal vs authority compliance

No new authority. The existing rollback now has fewer ways to claim success wrongly. Every added path either restores under the existing hash check or withholds.

## 5. Interactions

- The extra pre-read is one more helper call per file (about 0.05 s idle on the Studio), at most 64 files per bundle.
- The retry adds at most about 10 s of blocking, and only on a rollback that is already failing. Today a failing rollback blocks up to 3 s per file.
- `revokeImport`, quarantine and the loader's integrity check are untouched.

## 6. External surfaces

No route, config, wire or stored-format change. The rollback warning text is unchanged.

## 7. Multi-machine posture

Machine-local by design: this is the receiving machine applying files to its own disk. The transfer protocol between machines is unchanged.

## 8. Rollback cost

Revert the commit. No state migrates, and journals and latches are in the same formats.

## Conclusion

A failed approved import now ends with the person's files restored, or the job withheld with a named warning, also when the helper is stopped under load.

## Seen before

Searched: portable job import rollback restore | JobPortableSync restore helper timeout (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13 Chief ruling log (both #4680 failures, M5 job-portable-bundle 'updates a full-size owned file and restores it'); #4685 (merged 2026-12-14 UTC: the restore error is logged by name); 2026-11-21 lesson that a failed job migration rolled back by deleting jobs wholesale; 2026-12-13 Chief ruling on the M5 retry of #4680
Differs: #4685 made a failed restore visible. This change makes the restore retry, and makes a forward write that was stopped after its rename restorable at all, where before it was silently left changed. The 11-21 lesson is a different rollback (post-update migration), and the same principle holds here: only undo what this operation wrote.

## Second-pass review

**Reviewer:** Small Failures, 13 Dec 2026 17:18 PT: CONCUR on the restore fix (code read): pre-read with Errno 2 as the only absence; an errored forward write is rolled back only if the file holds the new bytes; restores retry within 3 attempts and 10 s with the hash check each time, and an already-removed created file counts as restored; each helper call stays at 3 s because it is synchronous in the server. Earlier, 17:03 PT, on the design: a 30 s limit on a sync call would freeze the server's event loop, so each call stays at 3 s with a bounded restore retry.

## Class-Closure Declaration

Class: an in-process rollback that trusts a helper's reply to know what it changed. Closed for this site by reading before writing and restoring by content hash, not by reply. The other mutating helper callers (`portableQuarantineIfHash` in revoke and the loader) do not keep a rollback list, so they are not this class.

## Evidence pointers

- Stub-python runs (scratchpad prf/run.mjs): main leaves the file changed and the rollback complete (updated and created); the fix restores. Restore failing once: the fix ends restored. Restore failing always: 3 attempts, withheld, warned. Remove applied then stopped: the file is gone, no warning, next import works.
- tests/unit/job-portable-restore.test.ts: the silent case first, then the created case, the never-applied case, a restore failing once (before and after its rename), a restore failing always, and a remove that applied and was stopped (restored, no warning).
