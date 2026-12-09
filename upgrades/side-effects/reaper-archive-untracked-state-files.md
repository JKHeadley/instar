# Side-Effects Review — reaper archives untracked state-folder files

**Version / slug:** `reaper-archive-untracked-state-files`
**Date:** `2026-12-08`
**Author:** `echo (disk steward)`
**Second-pass reviewer:** `independent non-author reviewer subagent, 2026-12-08 06:26 PT (findings and responses below)`
**Change class:** `Change class: capability — ladder: entry: monitoring.agentWorktreeReaper`

## Summary of the change

`src/monitoring/agentWorktreeGit.ts`: a new predicate, `isUntrackedStateResidue`, plus `untrackedArchivable`, lets an untracked regular file under `.instar/` be handled like an untracked gate record. It qualifies only when its first folder under `.instar/` holds no file tracked at HEAD, and no link lies on its path. `isClean` no longer counts such a file as work. `listArchivable` and `preserveGateRecords` archive it, verify it and unlink it before `git worktree remove`. A cumulative 256 MiB cap per checkout's archive folder keeps the checkout when exceeded (reported as `state-over-archive-cap`). The final re-check still fails on any new untracked file, and is now repeated right before the trash rename (`recheckPrepared`). New tests are in `tests/unit/agent-worktree-reaper-untracked-state.test.ts`. The spec and ELI16 are in `docs/specs/reaper-archive-untracked-state-files*.md`.

## Decision-point inventory

- `agentWorktreeGit.isClean` — modify — untracked state-folder files no longer make a checkout dirty.
- `agentWorktreeGit.listArchivable` / `preserveGateRecords` — modify — archive and unlink those files; new size cap refusal.
- `AgentWorktreeReaper` merge / in-use / detached checks — pass-through, unchanged.

---

## 1. Over-block

The cap keeps a checkout whose untracked state exceeds 256 MiB even when the files are pure logs. That is acceptable: it only delays reclaim. Untracked files beside tracked state source (`.instar/hooks/` and the like) keep the checkout even when they are scratch. That is deliberate.

## 2. Under-block

The real risk is the opposite: a hand-written file the author still wanted, sitting in an untracked-only `.instar/` subfolder of a MERGED, idle checkout. It is archived byte-for-byte under `<agent home>/.instar/instar-dev-decisions-archive/<worktree>/`, never deleted without a verified copy, so nothing is lost, but the author must look in the archive. A file written into `.instar/` at the same moment as the reap is caught by the final re-check.

## 3. Level-of-abstraction fit

This is the right layer. The classification lives beside the existing gate-record and generated-file rules in `agentWorktreeGit.ts`, and reuses the converged archive and re-check machinery instead of adding a parallel path.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface in the signal-vs-authority sense.

The reaper is a deterministic deletion-safety floor, not a message or behaviour gate. The change keeps it fail-closed. Any unknown (unreadable tracked layout, a quoted name, a link, a tracked change) is work, and a checkout is deleted only after a verified copy of every byte it holds beyond its commits.

## 4b. Judgment-point check

There are no competing signals. Each rule is a structural fact (git status code, file type, tracked folder), and the floor is "verified copy first".

## 5. Interactions

- The final re-check (`recheckResidueManifest`): unchanged. `removedUntracked` now also lists state files, which feeds the folder-collapse handling exactly as for gate records.
- Out-of-process removal and the reclaim child call the same `preserveGateRecords`, so they get the same behaviour.
- The report counts (`uncommitted-changes`) fall as checkouts become eligible; the dry-run projections include the archived bytes.

## 6. External surfaces

The archive folder grows by the archived files, which are small (under 5 MiB per checkout in the sample) and capped. There is no new route, config or message. Existing surfaces show more: `GET /worktrees/agent-reaper` can carry the new `state-over-archive-cap` reason, and the feature-evidence log records put-back recoveries.

## 6b / 6c

No operator surface. Visible differences are in existing records only: the keep reason `state-over-archive-cap` in the reaper report, and reclaim `kept` rows `recovered-put-back` / `put-back-journal-cleared` plus feature-evidence entries for put-back recovery.
- Screenshots: no screen change — server-side reaper classification only.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design. Each machine reaps its own `.worktrees/` into its own archive, because checkouts are physical per-machine folders. It sends no notices, adds no replicated state and generates no URLs. Status surfaces: no change to any `/status`, `/health`, `/capabilities` or `/channels` answer; the reaper report gains one keep reason. `GET /worktrees/agent-reaper` keeps its existing per-machine scope.

## 8. Rollback cost

The immediate off path is the existing `monitoring.agentWorktreeReaper.dryRun` switch (no new switch); a dry-run pass still finishes any put-back a killed removal left. The code back-out is a revert. Archived files stay in the archive and can be copied back by hand. No migration.

## Second-pass review (2026-12-08)

The reviewer found no path that deletes bytes without a verified archive copy. Verdict: concern raised. Each finding and its response:

1. **MEDIUM, change class line.** The original `correction` line had a `corrects:` form that is not accepted, and widening deletion is better declared a capability. → Fixed: the line now declares a capability; after round-1 review (I2) it names the ladder entry `monitoring.agentWorktreeReaper`. The off path is the reaper's existing switch.
2. **MEDIUM, unlink before the last checks.**
   - Before → fixed: an untracked file appended after its copy lost the new bytes, and a later keep left the checkout without its state files.
   - Re-hash: every untracked file is now re-hashed just before its unlink, and the step refuses on any difference.
   - Process scans: the fresh process scans run before the archive step as well as after it.
   - Put-back: when a later step keeps the checkout, its state files are put back from their verified copies (`restoreRemovedState`). The later steps are the re-check, a process scan, a `git worktree remove` failure, and in the reclaim child a fresh unmerged reading, a lock or any error before the rename.
   - Tests cover each case.
3. **MEDIUM, files directly inside `.instar/`.** → Decided: a new untracked file directly inside `.instar/` qualifies. Most of the sample is there: run logs and PR bodies. The spec now states this explicitly, and a test covers it. The archive keeps every byte, and the per-file re-hash closes the in-flight write case.
4. **LOW, link swap race between check and open/unlink.** → Accepted as residual. A swap needs a concurrent hostile writer inside an agent's own worktree. The copy of whatever was opened is still verified, so the result is never a silent loss.
5. **LOW, over-cap checkouts look eligible.** → Fixed, and corrected in round 2: `isClean` now applies the same cumulative check (`stateArchiveCapCheck`, identical earlier copies reused), so such a checkout is reported `state-over-archive-cap` and no pass fails on it.
6. **LOW, free-space margin.** → Accepted. This is existing behaviour from Nov 19. The disk-steward floors and gate watch the volume separately, and the cap bounds each checkout.
7. **LOW, suffix collision in archive names.** → Pre-existing. A 32-bit hash suffix on a same-named, same-worktree file is very unlikely to collide.
8. **LOW, an open class rule versus the Nov 19 closed list.** → The spec now states the departure explicitly.
9. **LOW, test gaps.**
   - Added tests: a direct child, a gate record together with state files, the cap in `isClean` at the limit and above it, an append between copy and unlink, a process scan before and after the archive step, and the put-back.
   - The reclaim child's put-back is covered through the shared `restorePrepared` dependency.

### Re-read (2026-12-08 06:29 PT): concern raised, fixed

The re-read raised one MEDIUM finding and four LOW. Each, with its response:

1. **MEDIUM:** an ignored-residue archive failure after the unlink kept the checkout without its state files.
   - Fix: each untracked file is now re-hashed immediately before its own unlink, which also closes the batch-hash window from the reviewer's point 5.
   - Fix: any failure during the unlinks or the residue archive puts the removed state files back before the error is raised.
   - Test: "an ignored residue archive failure after the unlink: state files put back".
2. **LOW:** the reclaim-child and failed-remove put-back claims had no tests. Fix: tests were added for both ("a failed git worktree remove…", "restorePrepared … with their mode").
3. **LOW:** `isClean` slowed sharply on checkouts with many untracked files. Fix: it now uses a Set.
4. **LOW:** a failed put-back went unrecorded, and file modes were lost. Fix: a failed put-back is now appended to the error the reaper records, naming the files whose archive copies are kept. A restored file gets its original permission bits back.
5. **LOW:** `preparedManifests` was never cleared. Fix: it is cleared at the start of each prepare and after a successful remove. The link swap on restore is the same class as residual 4, so I accepted it.

## Conclusion

The design changed once before build. "Ignore" became "archive", because the sample showed hand-written files. The tracked-folder rule and the size cap were added during design. Clear to ship after the unit suites pass and the second pass concurs.


## Round-1 design review (spec-converge, 2026-12-08 06:45-06:49 PT)

Three internal reviewers plus the constitution check raised 15 design points; every one is addressed in code or in the design document, and the change-class line above is corrected (it now names the reaper's existing ladder entry, which governs this widening; the reaper ships off fleet-wide and this reaches only machines an operator switched to live). Code changes after the 06:32 concurrence, all inside option A's narrow scope (untracked files under `.instar/` only; nothing for ignored state, logs or the test cache):

- archive copies owner-only (0600) in owner-only folders (0700); source opened without following a link;
- an archived file is never replaced (link into place, no overwrite; identical bytes reused, else hash suffix, else counter);
- credential-shaped state files keep the checkout (`isSecretShapedStatePath`, from `src/core/keyMaterialPaths.ts` plus common names);
- a 30-minute quiet period (`UNTRACKED_STATE_QUIET_MS`);
- the tracked-folder comparison ignores case;
- before each unlink: the link check again, the file re-hashed, and the archive copy on disk re-hashed;
- put-back writes at the exact path, never through a link;
- the cap is cumulative per checkout's archive folder;
- `recheckPrepared`: the final re-check again immediately before the trash rename, after the fresh merged read and the lock check;
- a put-back journal written before the first unlink, which the next pass reads to put files back after a killed run, once (round 2: validated, and read at the start of every pass); the `archived` row's removed-state list is an audit record only;
- `state-over-archive-cap` report reason (`stateOverArchiveCap` dependency);
- the prefix test before the tracked-layout read, and a fast dirty path for untracked files outside `.instar/`;
- an awareness entry, `src/data/awareness/reaper-archived-state-files.md`.

Over-block added: credential-shaped names and recently changed files now keep a checkout (both only delay reclaim). Interactions added: every pass first reads the put-back journals in the archive folder (one directory read plus one stat per archive entry), in the reclaim child before its trash phase and in the in-process reaper at the start of every pass, dry run included. Rollback unchanged: `dryRun: true` stops removal within the run; revert for the code.


## Round-2 review and the independent re-read (2026-12-08 07:03-07:06 PT)

The independent reader raised a concern (the journal was cleared after a failed put-back; the cumulative cap counted reused copies twice; four stale statements here). Round 2 security raised 8 design points and integration 2. All are addressed in code, with tests:

- `restorePrepared` clears the journal only when a manifest existed and every file came back, or the checkout is gone; a failed put-back keeps its journal for the next pass (test: a failed put-back keeps the journal through the reclaim child keep path).
- `stateArchiveCapCheck`: identical earlier copies do not count twice; `isClean` uses the same check, so an over-cap checkout reads `state-over-archive-cap` (tests: identical copies; evaluate maps the reason).
- The journal is validated before it is acted on (folder names its checkout, checkout directly under the worktrees folder and the same inode, state paths only, archive copies inside the checkout's own archive folder, no special mode bits, sizes within the cap); anything else is reported and kept (five tests, including a forged path and a re-created folder).
- The journal is written to a fresh exclusive temp name, fsynced, renamed, and its folder fsynced.
- Recovery runs in the reclaim child before its trash phase and at the start of every in-process pass, dry run included, so the off path never strands files (test).
- Volumes without hard links fall back to an exclusive, verified copy.
- The quiet period uses the later of modification and change time.
- The credential name list is wider (see the spec, rule 4); it only ever keeps a checkout.
- An identical older archive copy reused is tightened to owner-only.

Scope stays option A: only untracked files under `.instar/`. Accepted residuals, stated in the spec: the same-user window between the link walk and the open, and a writer quiet for over 30 minutes holding a handle from a process that neither works in nor names the checkout. Expected keeps such as a `recheckPrepared` refusal still produce `error` rows (as the existing re-check always has); that affects the ladder's harm metric and is noted for the ladder review.

## Second-pass review, round 3 (2026-12-08, independent reader on the final tree, two reads)

First read, concern (MEDIUM): a new archive pass could write over a put-back journal kept from an earlier run whose put-back failed, so those files would no longer be put back automatically (their archive copies stayed; no bytes lost). Fixed: `preserveGateRecords` refuses, and the checkout is kept, while a journal for that checkout is still in its archive folder and it has state files to archive. Test: "a kept put-back journal from an earlier run".

Second read, concern (MEDIUM): that refusal could block a checkout on every pass for good when recovery keeps a journal it will not act on (a re-created folder at the same name, an unreadable or refused journal, a put-back that keeps failing), while `isClean` still called it clean. Fixed: (1) the refusal applies only when there are state files to archive, so a checkout with only gate records is never blocked; (2) a journal whose checkout path now holds a different folder is retired to `.reaper-retired-putback.<ms>.json` (kept, beside its archive copies) instead of left in place; (3) `isClean` reports a checkout whose journal is still kept as dirty, and the reaper names the reason `putback-journal-kept` (new optional dependency `putBackJournalKept`), so it is neither counted reclaimable nor retried. A journal that is unreadable or refused still keeps its checkout, now visibly under that reason. Tests: the re-created-folder test now checks retirement; "a kept put-back journal → … putback-journal-kept"; "a kept journal does not block a checkout holding only gate records".

LOW, fixed: the journal recorded `mode & 0o7777` while the validator refuses anything above `0o777`, so a state file with a setgid or sticky bit made its whole journal unusable after a kill. Modes are now recorded as `mode & 0o777`. Test: "a state file with a special mode bit".

LOW, accepted and recorded: an archive folder keyed by checkout name is never pruned (fails safe as `state-over-archive-cap`); the cap check hashes up to 256 MiB per checkout per pass when sizes match; the Disk Steward tally (`DiskStewardPoster`) reads only the `in-use` and `uncommitted-changes` counts, so `state-over-archive-cap` and `putback-journal-kept` are visible in `GET /worktrees/agent-reaper` but not yet in the Disk Steward's posted line; two same-user TOCTOU windows were already listed as accepted risks; recovery rows may carry a non-path `path` value; untested paths are the link-less volume fallback, a kill partway through the unlink loop, the step-0 ordering inside `runReclaimChild` end to end, and a wiring test that checks only that each dependency is a function.

Third read (round 4, 11:09 PT): **Concur with the review.** Every remaining permanent keep is reported, on every pass or once at retirement; the reclaim child and the off-thread dry-run worker both see `putback-journal-kept` through the real dependencies. LOW edges recorded and accepted: a refused journal whose checkout was also re-created is not retired (validation runs before the folder-identity check), so that folder stays `putback-journal-kept` until handled by hand, reported; a refused journal for a checkout already gone adds error evidence each pass; a gate-record-only checkout can be removed while its journal still lists failed put-backs (archive copies remain); an over-cap checkout with a kept journal reports `state-over-archive-cap` rather than `putback-journal-kept` (both keep). Also untested: the retirement rename-failure branch; the wiring test's key list omits `putBackJournalKept`. The awareness entry now names `putback-journal-kept` and the retired-journal location.

Screen ds321 (Mini, 2026-12-08 11:36): tsc failed with TS2345 at `AgentWorktreeReaper.ts` `recoverPutBacks`. The evidence context passed the failed-file list as an array, but `FeatureEvidenceContext` allows only plain values. Fixed: `failedCount` (number) plus `failed` as one string joined with `; ` (the first five). There is no behaviour change and no test asserts that context. The integration (10/10) and e2e (2/2) lanes passed on the earlier tree.

Screen ds323 (Mini, 2026-12-08 12:20): 284 of 286 unit tests passed. Two reason-mapping tests (state-over-archive-cap, putback-journal-kept) got `in-use`: they built the reaper over the real dependencies, whose live in-use probe (process cwd scan, link index) runs first in `evaluate` and saw the temp checkout as in use on that host. Fixed in the tests only: both now set `isInUse: () => false`, as the reaper's other unit tests do. No source change.
