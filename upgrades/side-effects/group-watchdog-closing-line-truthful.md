# Side-Effects Review — Group: the watchdog counts only reloads launchd accepted and its closing line says how many agents are still failing

**Version / slug:** `group-watchdog-closing-line-truthful`

**Change class:** correction — corrects: observed: the watchdog log said all healthy at the end of runs where agents had failed their probe or were crash-looping with no fix, and a reload whose two launch commands were both refused still counted as recovered — surface: the watchdog template reload sites and closing log line

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Every reload site in the watchdog calls one reload step: a reload counts only when launchctl bootstrap succeeds and launchd then lists the job; when bootstrap is refused the legacy load still runs but never counts, the reload is logged as RELOAD-FAILED and the agent stays counted as failing, and the run ends with N checked, R reloaded, F still failing whenever any agent is left failing, instead of all healthy | watchdog-closing-line-truthful.md | every test file that names the watchdog template or the decision-surfaces baseline (19 files), inside the group screen on the Studio |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** composed on main after group 58 landed (pull request 4715).
- **Before READY:** the Studio ran the car's code through the memory gate on every test file that names its two changed source paths: unit 181 of 181 in 11 files, integration 28 of 28 in 8 files, none pending or failed; no end-to-end file names them; every report path matches the manifest exactly. The 31 ratchets run separately.

## Self-action
unbounded-self-action: none; none added: the same reload commands run at the same four sites under the same repair policy; a reload counts only when bootstrap succeeds and launchd then lists the job, and a reload that falls back to the legacy load never counts. A refusal preserves the prior failure count where a reset applied. It does not increment that count. A refused stale restart leaves the signal available for a later eligible check until expiry. When bootstrap is refused but the legacy load did work, that run reports the agent failing and keeps its fail count until a later successful probe clears it.

## Signal vs authority
No authority added: the counters feed one log line, and a refused reload is no longer reported as a success.

## Multi-machine posture
Machine-local by design: each machine runs its own watchdog and gets the new template on its next update.

## Rollback cost
Revert the commit: the next update restores the previous template through the existing template migration. Nothing else reads the closing line text.

## Seen before

- **Searched:** the watchdog records and the watchdog fixes landed this month
- **Found:** 9 Dec 2026, the probe-keeps-going change made the closing line print on every healthy run but did not count failures
- **Differs:** this counts only reloads launchd accepted and says how many agents a run leaves failing

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 14 Dec 2026. CONCUR on the group record by static review. Only the record and trace were added. The bootstrap and listing checks, uncredited fallback and retained restart signal match the reviewed member.
