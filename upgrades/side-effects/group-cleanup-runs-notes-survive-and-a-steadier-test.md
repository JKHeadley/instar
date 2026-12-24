# Side-Effects Review — Group: cleanup runs again, notes survive the export, and one test is steadier

**Version / slug:** `group-cleanup-runs-notes-survive-and-a-steadier-test`

**Change class:** correction — corrects: observed: since 2026-12-21 all 5 automatic cleanups on one machine were dry runs although cleanup is switched on; and on 2026-12-24 at 06:08 the built-in memory export deleted every line below the generated part of an agent's MEMORY.md — surface: the free space of a machine that stays short of space, the disk notice, and the memory file an agent reads at session start; tests: one test repeats the recovery pass until a held reply is sent

1. **Harm, one per member:** (1) Since 21 December 2026 all 5 automatic cleanups on one machine were dry runs although cleanup is switched on; 4 of them had listed 1.7 to 4.9 GB of npm cache. (2) The memory export replaced the memory file every six hours without reading it: on 24 December 145 of 146 lines below the generated part were gone. All 145 were pointers to notes that exist as files, so nothing was lost that time, but a lesson written there would have gone the same way; seven reports name it. (3) Two checks of main, on 18 and 19 December, needed a second try because one recovery pass skipped a held reply.
2. **Smallest change:** the count of weak cleanups no longer turns a run into a dry one; the export copies what stands below its own last line into the new file; one test repeats the recovery pass for at most 30 seconds.
3. **Left out:** a new setting or a second counter for the cleanup; text typed into the generated part of the memory file, and the automatic pointers, which are still dropped; why a recovery pass can skip a due reply under load. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Three weak cleanups no longer stop the cleaning | group-cleanup-runs-notes-survive-and-a-steadier-test.md | upgrades/side-effects/cleanup-runs-notes-survive-and-a-steadier-test.eli16.md |
| What stands below the generated part is copied into the new file | group-cleanup-runs-notes-survive-and-a-steadier-test.md | upgrades/side-effects/cleanup-runs-notes-survive-and-a-steadier-test.eli16.md |
| The recovery pass is repeated for at most 30 seconds | group-cleanup-runs-notes-survive-and-a-steadier-test.md | upgrades/side-effects/cleanup-runs-notes-survive-and-a-steadier-test.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves all three. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One clears tool caches, one writes the memory file, one is a test.
- **Which setting removes it?** The cleanup's own switch, as before. None for the memory file.

## Side-effects questions

1. **Over-block:** nothing is refused.
2. **Under-block:** a cleanup that frees little is tried again when it is due, not more often than every six hours. A memory file without the generated last line is kept whole once, so its content can stand in the file twice until somebody shortens it.
3. **Level of abstraction:** the cleanup rule goes where it stood; the export decides what to keep in the function that writes the file.
4. **Signal vs authority:** the count of weak cleanups is a signal for the notice and no longer decides. No new authority. See docs/signal-vs-authority.md.
5. **Interactions:** the cleanup still waits while npm or Xcode works. The guard that never overwrites a hand-written memory file with an empty export is unchanged.
6. **External surfaces:** the disk notice has one new sentence. The export's answers keep their fields.
7. **Multi-machine posture:** each machine cleans its own disk and writes its own memory file, as before.
8. **Rollback cost:** revert the commit, or one member's files. No migration or state repair.

## Framework generality

Framework-agnostic: no member has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: the cleanup stays bounded by one real run in six hours, a time budget for each run and a lock between agents. The export runs in its existing job and does not grow the file on repeated runs.

## 6b. Operator-surface quality

No page or button changes. The disk notice says that cleaning is not enough instead of saying that it is paused.

## 6c. Delight the user

A machine that is short of space goes on helping itself, and an agent keeps what it wrote down.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One real cleanup in six hours at most, a time budget and a lock; no loop or timer is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** an earlier guard keeps a hand-written memory file when the export has nothing to show; the cleanup's pause was part of its first version.
- **Differs:** the memory repair covers the ordinary export; the cleanup repair removes a rule and adds none.

## Constitution check

Checked once for each change on 24 December 2026, all three runs completed. Cleanup: three points, one right and corrected (the first wording was untrue for a machine on an older version), two answered in the record. Memory file: three points, answered in the record; named as open is that a pointer whose note could not be written keeps only its first 120 characters until the next export, as today. Test: one point, the limits of the repeat, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Automatic cleanup runs again on a machine that stays full

Tier 1. Runtime files: src/monitoring/DiskSteward.ts, src/monitoring/DiskStewardPoster.ts, src/monitoring/diskStewardMain.ts, src/monitoring/diskSteward/pruneRunner.ts. Test files: tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts. Specification: docs/specs/disk-steward.md.

- **Harm removed.** After three real cleanups that each freed under 1 percent of the disk, every automatic run became a dry run until one cleanup freed 1 percent (about 10 GB there) or the disk left the warning band (149 GB free). On a machine that stays short neither happens by itself. The one extra attempt for each shortage ran on 21 December at 15:51 UTC, met a running npm, freed 0 bytes and counted as used.
- **Smallest change.** Taking away: the count no longer turns a run into a dry one, and the extra attempt with its saved flag and its npm-only mode goes. The runtime code gets shorter.
- **Left out on purpose.** No new setting, no second counter, no exception for a busy npm. The count itself stays, because the notice uses it.
- **Visible text.** The notice said "Automatic cleanup is not freeing enough, so it is paused until space recovers." It now says "Automatic cleanup is not freeing enough; space has to come from elsewhere."
- **What still limits a cleanup.** The switch and the dry-run setting; the warning band; at most one real run in 6 hours; the size limit of the npm cache; no removal while npm or Xcode runs; the shared lock between agents; the time budget of each run. Repeats also back off to one in 24 hours while little can be cleared.
- **What runs for real again.** The pause also stopped two other steps of the same run: cutting the agent's transcript archive when it is above its own limit, and removing the leftovers of interrupted updates. The archive does not rebuild itself like a cache; it is cut only above its limit, as on every machine that never paused.
- **Over-block.** Nothing is refused.
- **Cost.** A machine with little to clear starts one short child process where it started a dry run before. An npm cache that was cleared is downloaded again when needed.
- **Layer and authority.** The change takes a decision away and adds none. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine counts and cleans for itself, as before. The sending machine writes the notice for every machine; the new sentence is also true for one that still runs the older version.
- **Interactions.** The saved flag of the extra attempt may still stand in a state file; nothing reads it.
- **External surfaces.** GET /disk-steward keeps its fields; the counter is still reported.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of DiskSteward.ts; the run record of one machine since 29 November; tests that name the count.
- **Found:** two earlier repairs of the same pause: runs that only met busy tools no longer count, and #4894 no longer counts empty plans and added the one extra attempt.
- **Differs:** both kept the pause and narrowed it. This change removes it.

### Constitution check

One run on this record, completed, three possible violations.

- **Verify the State, Not Its Symbol.** Right, and corrected: the first wording said "It keeps running", which is untrue for a machine on an older version. The sentence no longer says so.
- **Capacity Safety: No Unbounded Self-Action.** The run stays bounded without the pause: one real run in 6 hours at most, one in 24 hours while little can be cleared, a time budget for each run and a lock between agents. Before this change the same child process started just as often, as a dry run.
- **Judgment Within Floors.** It asks for evidence for the 6 and 24 hours. Both are present behavior and not touched. A first drop into the critical range still cleans at once.

### Framework generality

The change is framework-agnostic: it is disk handling on the server and has no branch on claude-code, codex-cli or gemini-cli.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: Notes added to the memory file survive the next export

Tier 1. Runtime file: src/memory/MemoryExporter.ts. Test file: tests/unit/memory-exporter.test.ts.

- **Harm removed.** The built-in job reflection-trigger tells the agent to append lessons to MEMORY.md, and insight-harvest tells it to update that file. The built-in job memory-export replaced the file every six hours without reading it. Seven reports name this. Counted on 24 December 2026 in two backups of one agent, before and after the 06:08 export: 146 lines below the generated part before, and 145 of them gone after. All 145 were pre-compaction pointers whose notes exist as files, so no content was lost in that run.
- **Smallest change.** One function that returns what the exporter did not write, and one call before the write. The existing footer line is the border; no new marker, setting or file.
- **Left out on purpose.** Text typed inside the generated part: it cannot be told apart from entries that left the database, so it is still replaced. Pre-compaction pointers are still dropped at each export, as before: 453 and 480 were written on 23 and 24 December, and keeping them would grow the file without limit. An export with the footer switched off still replaces the file, because then no border exists; the built-in job does not switch it off.
- **Over-block.** Nothing is refused.
- **Over-keep.** A file without the footer is kept whole once, below the generated part. If its content had been imported into the database earlier, it stands in the file twice until somebody shortens the notes. Notes are never removed by the export, so shortening them stays with the memory-hygiene job.
- **What the operator sees.** The memory file as before, with the agent's own notes at its end.
- **Layer and authority.** No gate and no decision. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The file belongs to one machine's agent home and is written there as before. Nothing is sent to another machine.
- **Interactions.** The pre-compaction flush adds its section again after the kept notes. The guard that never overwrites a hand-written file with an empty export is unchanged.
- **External surfaces.** The export route and the command line write through the same function and gain the same behavior. Their answers keep their fields; the file size includes the kept notes, the token estimate still counts the generated part only.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** open and merged changes that name MemoryExporter; the callers of the exporter; the jobs that write MEMORY.md.
- **Found:** an earlier guard in the same function keeps a hand-written file when the database has nothing to show.
- **Differs:** that guard covers only the empty export. This change covers the ordinary one.

### Constitution check

One run on this record, completed, three possible violations. Nothing was added to the change after it.

- **Archiving May Never Mean Deleting; Structure Decides Alone Only on an Exact Match.** Both ask whether a dropped pointer could be the only trace of a note. The flush writes each note to its own file before it writes the pointer; for all 145 pointers dropped on 24 December the file was there. If writing a note's file fails, its pointer is written all the same, and only its first 120 characters remain until the next export. Dropping the pointers is present behavior and not made wider here.
- **Always a Multi-Machine Entity.** Right in general, not in this change: where the memory file lives is unchanged. What is shared between machines is decided by the memory database and its own replication.

### Framework generality

The change is framework-agnostic: it is file handling on the server and has no branch on claude-code, codex-cli or gemini-cli.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The held reply test allows a second pass

### Three questions

1. **Harm removed, and how often:** two second tries of telegram-held-retry-format-lifecycle in checks of main, on 18 and 19 December 2026. Both times the one recovery pass after the restart answered that it had processed nothing.
2. **Smallest change:** the test repeats the pass, at most 30 s, until one has sent the reply.
3. **Left out on purpose:** why a pass can skip a due reply under load. That is open since #4150; the program comes back to it by itself with the next pass.

### What is known and what is inferred

- Known: recovery is a repeated pass in the program; a pass that skips a due reply leaves it for the next one.
- Known: the unit test of the same recovery, recovered-history-format, was repaired in the same way on 29 November (#4150).
- Not known: which of the possible skips happened; the log of those runs does not say it.

### What changes

- `tests/e2e/telegram-held-retry-format-lifecycle.test.ts`: the pass after the restart is repeated every 250 ms until one answers "one processed, one sent". All checks after it stay, among them that the network was called exactly once and that a further pass sends nothing.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A program that needs several passes on a quiet machine too would no longer turn this test red.

### 3. Level-of-abstraction fit

In the test that was red; the same form is used in the unit test already.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The case has 180 s; its waits before this one take at most about 50 s.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: If it misses again, no pass sent the reply for 30 s, and that is a fault of the program.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the second tries of the checks of main since 16 December, every use of the recovery pass in the tests, the history of recovered-history-format
- **Found:** #4150, the same repair in the unit test
- **Differs:** it did not touch this end-to-end test.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
