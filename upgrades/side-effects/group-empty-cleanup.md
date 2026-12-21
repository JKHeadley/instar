# Side-Effects Review — Keep empty plans from pausing cleanup

**Version / slug:** group-empty-cleanup

**Change class:** correction — corrects: observed: two empty Studio cleanup plans caused a pause that persisted through a critical reading — surface: src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/pruneRunner.ts, src/monitoring/diskStewardMain.ts

## What this composition holds

Two corrections to automatic cleanup under the approved Disk Steward specification, section 3.6. On a disk of about 926 GiB, one cleanup freed 7.64 GiB and two found nothing. That sequence raised the failure count to three. The pause then persisted through a critical reading.

## Decision points

Leave the counter alone only for a confirmed empty plan or the existing busy deferral. Keep the three-failure pause and the threshold of one percent of disk capacity. Permit one additional automatic npm cache attempt in a paused episode while the disk is critical.

## 1. Over-block

An unknown skip reason still follows existing accounting. When another agent holds the shared lock, the existing rule still counts the run toward the failure limit. On the extra attempt, `another-agent-running` reports only the npm row and spends the opportunity.

## 2. Under-block

Check both planned bytes and items. An explicit error or an unreadable measurement still counts under the existing rule. The extra attempt can remove only the npm package cache. The runner passes that restriction to the child, which skips DerivedData, the transcript archive, interrupted update folders and optional size scans. The existing shared lock, size limit and both busy checks apply. A busy result spends the opportunity even if nothing is removed.

## 3. Level-of-abstraction fit

The automatic cycle saves its reservation before starting work. A failed state write blocks the attempt. A declined start returns the reservation. A crash after reservation can cost the attempt. The common result recorder handles both ordinary completion and recovered results. It records the last run and interval even when the count stays unchanged.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the category outcomes inform the existing failure counter. Only the existing cleanup runner can remove files.

## 5. Interactions

Manual runs, dry runs, busy deferrals and episode resets keep their prior behavior. Automatic cleanup may remain available longer during a warning. An already paused critical machine gets the opportunity at its next eligible cycle. An absent reservation field means unused. An ineffective attempt still counts. A successful cleanup can clear the pause under the usual rule. Only episode boundaries renew the opportunity.

## 6. External surfaces

A disk warning can now avoid reporting that cleanup failed when nothing qualified for removal. No message format, route or configuration changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

The shared lock uses the home directory supplied by the child, which uses os.homedir() in production. The extra attempt leaves the previous folder size report in place. Other users of that cache may need to download packages again. The count is machine-local by design because each disk has its own cleanup history. The existing lease holder still delivers notifications.

## Self-action

unbounded-self-action: none. One extra attempt per episode uses the existing schedule and time limits.

## 8. Rollback cost

Revert this correction through the ordinary release process. Older code ignores the additional state field. Removal of files cannot be undone by rollback.

## Seen before

- **Searched:** DiskSteward, diskStewardMain, the four category producers, busy deferral tests and the Studio audit.
- **Found:** The busy-only exemption requires positive planned bytes. An empty plan never qualified.
- **Differs:** An explicit list of no-work outcomes protects real measurement failures from being treated as empty.

## Second-pass review

**Reviewer:** Disk Steward (non-author)

**Independent read of the artifact: concur**

Disk Steward reviewed the cache restriction and lock behavior in 0c7971ec and concurred in f06492ce. The declaration names all three production files.
