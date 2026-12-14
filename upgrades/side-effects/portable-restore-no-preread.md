# Side-Effects Review — portable job import: a failed apply restores or withholds, with no extra helper launch

**Version / slug:** `portable-restore-no-preread`
**Date:** `2026-12-13`
**Author:** `Echo (Version Compatibility)`
**Second-pass reviewer:** `Project Momentum (non-author) — HOLD 20:05 on 228fe657 (active-row spread), HOLD 20:08 on 5402311d (journal JSON level), CONCUR 21:03 on 5402311d + test blob bee17bb7`
**Change class:** correction — corrects: observed: on 13 Dec 2026 (#4680, M5) and 5 Dec 2026 (#4303, M5) job-portable-bundle failed in full runs; read from the code, a forward write whose 3 s helper is stopped after its rename never enters the rollback list, so the rollback reports complete while the file stays changed, and a restore that loses to load is never retried — surface: JobPortableSync approved-import apply and rollback

## Summary of the change

Revision of the restore fix that left group 41 on 13 Dec (#4692 red on the M5). That version read each file before writing it, one more python helper launch per file on every import. In job-portable-bundle.test.ts those launches spend the full-size case's one shared 300 s helper budget, and in the product each is one more 3 s call that can be refused under load. This revision costs nothing on the normal path. Tier 1. Size: 3 files of code and tests, about 70 changed lines.

1. A forward write stays one helper launch, as on main. There is no read before it.
2. A forward write that throws goes on the rollback list as `uncertain`. On rollback it is read once. If the file holds the new bytes, it is PRESERVED, not undone: its earlier bytes were never read, and it may have held these exact bytes before the import. The rollback is then reported incomplete with a warning naming the file, which keeps the job withheld. If the file holds anything else or is absent, nothing landed and nothing is done.
3. A preserved file is a verdict, not a transient failure, so it is not retried.
5. On an incomplete rollback the ORIGINAL pending journal row (as written before any file write, with `previous`) is persisted again with `unrestored`: the bundle's own paths of the files left as found, at most 5 of at most 160 characters. Never the in-memory row, which is already `active` when the final journal write is what failed (Momentum's hold, 20:05); `previous` is what lets recovery quarantine an earlier manifest. `gaps()` names those files, and lists journal rows before the generic latch rows, because the coverage monitor reads only the first 20.
4. Restores of files this install did change (the helper replied) are tried up to 3 times within 10 s, each the existing hash-checked call. A created file that is already gone counts as restored.

The per-call limit stays 3 s, because the call is synchronous inside the server.

**Proportion:** a second version of one change, after a red in a group run; one review round expected.

## Decision-point inventory

- Rollback completeness in `installFenced`: complete puts the journal back and clears the apply latch, so the job is usable; incomplete leaves both, so the job is withheld. This change reports incomplete in one more case, a write that may have landed, and never claims complete while such a file is changed.

## 1. Over-block

- A write killed after its rename used to be silently left changed and reported complete (main), or restored (the first version). It now withholds the job. That is a stricter outcome for a rare case, and it is visible: the job is listed as "portable installation interrupted; job withheld".

## 2. Under-block

- A process killed outright between rename and reply never runs this rollback. The pending journal and apply latch written before any file write still make the loader refuse the job (`AgentMdJobLoader.ts:375`). Unchanged.
- A restore that loses every attempt for 10 s under extreme load leaves the job withheld and warned, as before.

## 3. Level-of-abstraction fit

The rollback list belongs to `installFenced`. The helper stays a single-file, hash-checked primitive, and no new helper mode is added.

## 4. Signal vs authority compliance

No new authority. The rollback claims success in fewer cases. Every path either restores under the existing hash check, or preserves the file and withholds the job.

## 5. Interactions

- Helper launches on a clean import are equal to main: one write per file. A new test counts them.
- On a failed import: at most one read per uncertain file, plus the existing restores. Restoring a CREATED file reads once before its hash-checked remove, so a rollback costs up to one extra launch per created file, on the rollback path only (Small Failures, 20:05).
- Helper launches in job-portable-bundle.test.ts's full-size case (three approveImports of the same 3-file bundle; the second fails at the journal and restores one updated file), counting writes, reads and restores only (collect and other launches are equal in all three): main 3 + 4 + 3 = 10; the first version of this fix 6 + 7 + 6 = 19 (one read before each of 9 writes); this revision 10, equal to main. The restore test's new case asserts the clean-import part: 3 writes, 0 reads.
- `revokeImport`, quarantine and the loader's integrity check are untouched. A withheld job is shown by `gaps()` and refused by the loader, which is existing behaviour.

## 6. External surfaces

No route, config, wire or stored-format change. The rollback warning gains a reason, "forward write may have landed; earlier bytes unknown, file preserved".

## 7. Multi-machine posture

Machine-local by design: the receiving machine applies files to its own disk.

## 8. Rollback cost

Revert the commit. No state migrates.

## Conclusion

A failed approved import ends with the files restored, or the job withheld with a named warning, and a normal import costs exactly what it does on main.

## Seen before

Searched: portable job import rollback restore | JobPortableSync restore helper timeout | job-portable-bundle shared helper deadline (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13 restore fix 229b1ce0 (group 41, #4692): red on the M5 in job-portable-bundle.test.ts 'updates a full-size owned file and restores it if journal commit fails', 'portable-filesystem-refused: spawnSync python3 ETIMEDOUT' at portableWrite, under the case's shared 300 s helper budget (whether the budget ran out is unrecorded; Chief 20:50:08 counts it as a load-sensitive loss on main with this fix's contribution unproven); the fix's read before every write added a launch per file (VC, Small Failures, Throughput, ODC, Chief 19:59:55). The same file failed on the M5 on 5 Dec (#4303) and 13 Dec 13:22 (#4680), and the same error on main on 24 Nov.
Differs: this revision removes the per-write read entirely, and treats a maybe-landed write as preserved and withheld instead of restored.

Found (this change's own screen): 2026-12-13 21:25, Mini screen 1089 RED on two launch-count cases of tests/unit/job-portable-restore.test.ts (0 reads expected, 2 seen; 1 expected, 3 seen); everything else in that screen green, the bundle file included. Cause, settled by three independent reads (VC, Momentum, Throughput; Chief 21:27:08): the test reset its launch log BEFORE stage() ran collectPortableJob on the source, whose two helper reads (JobPortableBundle.ts:50 manifest, :63 job body) were counted; the import path's only reads are JobPortableSync.ts:490/:498 inside restoreChanged, reachable only on a rollback. No source change: the two cases now collect first, reset the log, then run only the import; expectations unchanged (0 and 1). Class: a launch count must cover exactly the window under test; trace what the fixture's own setup launches.

## Second-pass review

(pending: Project Momentum, per the Chief's 20:01:38 condition: confirm in the code that the job cannot run while withheld, and that the warning reaches a place a person or agent will see)

## Class-Closure Declaration

Class: an in-process rollback that trusts a helper's reply to know what it changed. Closed for this site: a write without a reply is checked by content and never reported as rolled back while its new bytes are in place. The other mutating helper callers keep no rollback list.

## Evidence pointers

- tests/unit/job-portable-restore.test.ts: a clean import launches the helper only to write (3 writes, 0 reads); the silent update and the silent create are preserved, warned and withheld (`gaps()`, then 'interrupted-import-needs-rollback'); a preserved file is read once; a never-applied write is left alone; a restore failing once, a restore failing always, and an already-removed created file.

## Second-pass review

Reviewer: Project Momentum, 13 Dec 2026 21:03 PT, independent read, CONCUR on 5402311d with tests/unit/job-portable-restore.test.ts blob bee17bb7: both assertions follow the writer's {version, jobs} wrapper; the saved pending row keeps the previous manifest hash; the latch and pending state withhold execution; the named gap precedes the generic latch rows in the coverage alert path; only those two test lines changed. Screening still required, including three timed runs of job-portable-bundle.test.ts. Earlier holds: 20:05 on 228fe657 (the in-memory active row was persisted on the journal-failure path, so the file name never reached the alert), 20:08 on 5402311d (the test read the journal one JSON level too high). The Chief parked the fix at 20:05:54 and lifted the park at 21:02:36 because lanes were free.
