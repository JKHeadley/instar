# Side-Effects Review — A Stopped Run's Lane Temp Folders Are Removed at the Next Run

**Version / slug:** local-verify-run-named-temp-folders
**Date:** 2026-12-18
**Author:** Echo, Small Failures
**Second-pass reviewer:** Scaling the Test Line (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only shortens how long a stopped run's own temp folders wait before the existing sweep removes them

## Summary of the change

Tier 1. A run child stopped by a signal (a main-moved retire, a cancel, a server restart) never reaches its own cleanup, so its lane temp folders (`lv-tmp-…` in /tmp) stayed until the orphan sweep's 4-hour age rule removed them. On the evening of 18 December four stopped runs on the Studio left about ten folders each, and Disk Steward removed 37 of them by name.

- New `src/localVerify/runTempName.ts` (pure): `runTempPrefix(token)` names a run's lane folders `lv-tmp-<first 8 hex of the attempt token>-XXXXXX`. Without a valid token it keeps the plain `lv-tmp-`. `RUN_TEMP_NAME` matches only that shape.
- `runVerifyMain.ts`: passes the run's attempt token to `realSeams`.
- `orchestratorSeams.ts`: `mkdtemp('lv-tmp-')` uses the run prefix (other prefixes such as `lv-tmux-` are unchanged); new `runTokenAlive` and seam `runsAlive()`, which reads the process list at the moment it is called.
- `orchestrator.ts` `sweepOrphanTempDirs`: lists the temp root, then reads the process list once. A run-named folder of this agent's is removed, at any age, only when no command line carries `--attempt-token <prefix>` and no process uses the folder. A plain name keeps the 4-hour age rule.

## Decision-point inventory

- `sweepOrphanTempDirs`: one decision changed (when a run-named folder is removable). Everything else in the sweep is as before: owner marker, real directories only, the scoped removal seam, never throws.

## 1. Over-block

None. A folder kept today is kept, or removed earlier only when its run is confirmed gone.

## 2. Under-block

Removal of a run-named folder requires all of: this agent's owner marker; a readable process list taken after the listing; no command line carrying the token prefix; no process with its working folder in it or naming it (lsof working folders and ps command lines, not every open file). Age never removes a run-named folder: a live, unknown or unreadable run keeps it. A shared 8-character prefix (another live run, or a failed-file diagnosis child) can only keep a folder.

## 3. Level-of-abstraction fit

The naming rule is one small pure module used by the seam and the sweep. The sweep stays the only place that removes lane temp folders.

## 4. Signal vs authority compliance

Cleanup of this agent's own temporary folders only. No verify result, credit or merge decision changes.

## 4b. Judgment-point check (Judgment Within Floors standard)

Deterministic: an exact name pattern, an exact argv match and the existing in-use check.

## 5. Interactions

- The sweep runs at the start of each run (unchanged), so a stopped run's folders go when the next run starts, which usually follows a cancel or retire within minutes.
- One extra process-list read per sweep, only when run-named folders are present. The existing in-use check keeps its 10-second cache.
- Leftover plain-named folders from before this change still go by the age rule.

## 6. External surfaces

None: no route, config, storage format or network call.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None changed; the existing `orphan-tmp-sweep` log line counts removed and kept as before.

## 7. Multi-machine posture (Cross-Machine Coherence)

Verifier change, paired install. runTempName.ts, orchestrator.ts, orchestratorSeams.ts and runVerifyMain.ts are in the hashed verifier import graph. Install on the Studio first, then the peers.

## 8. Rollback cost

Revert the commit with a paired install. Folders named under this change match `lv-tmp-` and then fall back to the 4-hour age rule.

## Migration parity

No agent-installed file, config default, template or hook changes.

## Unverified, stated plainly

The removal path was exercised with fakes in unit tests and with real folder creation (name and owner marker) in safeGitCarveOut. No real stopped run has been swept by it yet.

## Seen before

- **Searched:** upgrades/side-effects for the lane temp sweep, attempt sweep and owner marker reviews.
- **Found:** 2026-12-10 (lv-tmp-orphan-sweep, #4560) and 2026-12-15 (local-verify-attempt-sweep, #4729).
- **Differs:** Those made the sweep work and limited it to this agent's marked folders by age. This one lets a folder go as soon as its own run is confirmed gone.

## Second-pass review

**Reviewer:** Scaling the Test Line, 18 December 2026.
- HOLD ba2285ed on lvt1 (1055fc04): age could override a live or unreadable token. Fixed in lvt1c: a run-named folder is removable only when its run is confirmed gone, at any age.
- CONCUR 17620be6 on lvt1c 7be4a866 (delta 4a55ef9a): ten in-memory checks at 1 ms and at exactly four hours; only a confirmed-gone token was removed. A later edit corrected only a code comment's figures.
