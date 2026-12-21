# Side-Effects Review — an update removes the cached downloads of old instar releases

**Version / slug:** `group-npm-cache-old-releases`
**Date:** `2026-12-21`
**Author:** `echo`
**Change class:** correction — corrects: observed: on 2026-12-21 one test machine's npm cache held 26 instar releases older than the two installed, about 47 MB each, while its free space ran down to the line where test runs stop starting — surface: installing an update no longer leaves a growing pile of old instar downloads on the disk

## Summary of the change

Tier 1, one new source file, two changed source files, one new test file and two changed test files (about 160 lines of source including comments, 240 of test). Effort: one design pass, one rework of the busy check after a hold, no spec review rounds.

npm keeps every package it downloads. `UpdateChecker` installs `instar@<version>` from the registry for each update and nothing ever removed the earlier downloads. After a successful update, as the last step, `UpdateChecker` now lists the cache keys (`npm cache ls`), picks instar release tarballs strictly older than both the version it replaced and the version it installed, and removes each with `npm cache clean <key>`.

The existing disk cleanup's busy check (`npmBusy`) missed an npm install whose flags come first (`npm --prefix /x install`). A shared recogniser, `isNpmInstall`, closes that in both places. The disk cleanup's 30-minute limit on installs is unchanged and deliberate: without it one stuck install would stop an emergency cleanup for good, and its separate write check covers an active download.

## Decision-point inventory

- `oldReleaseKeys` — added: decides which cache entries may go. An exact pattern for the public registry's instar tarballs, plus a version comparison. Every doubt keeps the entry.
- The in-use check in `dropOldCachedReleases` — added, repeated before every removal: an npm install of any age, a starting `npx` (`npmBusy`), or an entry in the cache's write folder changed in the last two minutes (`cacheBeingWritten`). An unreadable process list or write folder counts as in use.
- `npmBusy` — modified: also counts an install whose flags come first, within its existing 30 minutes.

## 1. Over-block

It may skip more often than strictly needed: any npm install still running on the machine, a freshly started `npx`, or a recent write to the cache stops the step. The next update tries again. An install that hangs for days keeps this step off for as long; the log line says so, and the disk cleanup is not affected.

## 2. Under-block

- A machine that installs from a local package file records no registry key, so there is nothing to remove for those installs.
- Downloads from a private registry mirror are not matched and stay.
- npm and this step share no lock. An install of an OLD instar release that starts between the check and the removal can fail and need a retry; the updater already retries three times. This is the risk the existing disk cleanup accepts, on a much smaller target.
- On Windows the process list used here cannot be read, so the step never removes anything there.

## 3. Level-of-abstraction fit

Right layer. The update step creates these downloads and is the only place that knows which two versions are installed. The disk cleanup works on the whole cache, above a size limit; it stays the backstop.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. No blocking authority is added. The step cannot refuse, delay beyond its time limit, or fail an update.

## 4b. Judgment-point check

No heuristic at a competing-signals point; the choice is an exact pattern and a number comparison.

## 5. Interactions

- Runs after promotion, rollback record and migrations, so a failure cannot leave an update half done.
- `rollback()` uses the kept folder, not the cache. A later install of an exact older version downloads it again.
- The time added to a successful update: one `npm cache ls` (about 4 s on a large cache), then a short check and one command per old release, about a minute in total at most. The time left is read after each check, so a slow check cannot push a removal past the limit. In normal use one old release is removed per update.
- `npmExec` gains an optional output limit, because the key list of a large cache can exceed the 1 MB default. Existing calls are unchanged.
- If the disk cleanup empties the cache at the same time, a removal finds nothing. npm reports that and exits 0.

## 6. External surfaces

- The npm cache of the user account, which other agents on the machine may share. Only instar's own old release files are removed.
- One log line per update that found something. No route, notice or setting.

## 7. Multi-machine posture

Machine-local by design: each machine has its own npm cache and its own two installed versions. No notices, no durable state, no URLs.

## 8. Rollback cost

Pure code change: revert and ship a patch. Nothing stored. A removed download is fetched again on demand.

## Seen before

- **Searched:** the history of src/core/UpdateChecker.ts and src/monitoring/diskSteward for npm cache and update leftovers.
- **Found:** #4894 (2026-12-21) limited the disk cleanup's critical retry to npm's cache. The cleanup itself, older than that, empties the whole cache above a size limit.
- **Differs:** both empty the whole cache and wait for a quiet machine. Neither removes single old releases, and neither runs as part of an update.

## Second-pass review

**Reviewer:** Small Failures (non-author)

**Independent read of the artifact: concur**

This verdict is on the first version. It found no blocking harm: only old instar releases can be removed, the step cannot fail or hang an update, a check runs before every removal, and the change class is right. Operations then held that version for its busy check, which let go of an install after 30 minutes, missed flags-first installs and did not look for active writes. This version closes all three and reads the remaining time after the check; Operations reads the changed part before the screen. Two suggestions were considered and not taken:
- Run the step after the restart, because it sits between the update and its restart. In normal use it adds a few seconds, a minute at most, and only once for a machine with a backlog. Running it in the new process would need stored state about which versions were installed.
- List with `npm cache ls instar`. That form filters through npm's own lookup of the package; the plain list is the form that was proven on a real cache.

## Conclusion

Small, bounded correction at the place that creates the downloads.

## Evidence pointers

- Tests: tests/unit/npmCacheOldReleases.test.ts, tests/unit/UpdateChecker.test.ts (the update step's own case), tests/unit/diskSteward-pruneCategories.test.ts (the shared recogniser).
- npm's behaviour was checked on throwaway caches with npm 10.9.9: a registry install records one key per download; cleaning it removes entry and content; a later install downloads the package again; another package still installs offline from the same cache.
- The new module itself, run with real npm on a throwaway cache holding instar 0.1.1, 0.1.2, 0.1.3 and is-number: with 0.1.2 and 0.1.3 as the installed versions it removed exactly 0.1.1.
- The same command, one exact key at a time, removed 26 old releases from the real cache of a test machine (npm 11.19.1) on 2026-12-21: 1.2 GiB came back, and all 26 keys and their contents were confirmed gone.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.
