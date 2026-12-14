# Side-Effects Review — Watchdog: repairs run on the agent's own node

**Version / slug:** `watchdog-agent-node`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Safe Build Updates (non-author)`

**Change class:** correction — corrects: observed: on 14 Dec the Mini's watchdog would start the shadow-restore helper with /usr/local/bin/node (v26.10.0), the first system node it finds, while that agent's own server runs nvm v24.14.1; v26.10.0 refuses the helper's folder copy, so the watchdog's restore failed where the server's own node would have passed — surface: src/templates/scripts/instar-watchdog.sh (which node runs a repair), its pin in scripts/blocking-decision-surfaces-baseline.json, and a new unit test

## Summary of the change

The watchdog picked a node for two repairs, running the shadow-restore helper and re-pointing a broken node link, by trying /opt/homebrew/bin/node, /usr/local/bin/node and /usr/bin/node before PATH. That is the machine's first system node, which need not be the node the agent's own server runs. Now both repairs use, in order: the explicit override (as before), the agent's own node link when it runs, the node that link pointed at the last time the watchdog saw the agent healthy (recorded on each healthy pass in the watchdog's own state folder as `<label>.last-good-node`, absolute paths only; nothing is written into any agent's home), and only then the old machine list.

Limit, stated plainly: this fixes the case where the server's node works and the system node does not. An agent whose own server node refuses the helper's copy (three such agents on the Mini on 14 Dec: two on v24.22.3, one on v26.10.0) is covered only by the restore-helper fix, not by this change.

**Proportion (revision 1 included):** Tier 1, 1 shell script (two small functions, two call sites, one line on the healthy path), 1 pin update, 1 new unit test file, 1 commit.

## Decision-point inventory

- `agent_node` — add — which node runs the restore helper and which node a broken link is re-pointed to.
- healthy pass — modify — also records the agent's node link target.

## 1. Over-block
None: no repair is skipped that ran before; when the agent's node is unavailable, the old machine list is used.
## 2. Under-block
None added.
## 3. Level-of-abstraction fit
The choice stays in the watchdog beside resolve_node; the other resolve_node callers (peer escalation, identity probe, signals, rule state, launchctl wrapper) run small scripts that any node can run and are unchanged.
## 4. Signal vs authority compliance
- [x] No — which node runs an existing repair, not whether it runs.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new judgment.
## 5. Interactions
A new one-line file per agent label in the watchdog's own state folder (beside its other per-agent heal state), written atomically (unique temp name, then rename) and only when its content changes. Revision 1: the first version wrote this record into each agent's own .instar/bin; the watchdog checks every resident agent in the login, including other people's agents, so the reader found it would write into homes that are not ours on every healthy pass. Moved to the watchdog's state; a test proves nothing is written under the agent's state folder. The explicit override keeps first place, so the existing watchdog tests that set it behave as before.
## 6. External surfaces
None.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface — log lines only (the relink log names the node chosen, as before).
## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local, as before.
## 8. Rollback cost
Low; revert restores the machine list. The extra file is harmless if left.

## Migration parity
Existing machines receive the changed script on their next update; no new migration. PostUpdateMigrator calls migrateFleetWatchdog on every migration run; it loads the template with loadTemplate('scripts', 'instar-watchdog.sh') and writes ~/.instar/instar-watchdog.sh whenever the content differs (`if (scriptChanged) fs.writeFileSync(scriptPath, scriptBody, { mode: 0o755 })`). It skips only throwaway agents and non-macOS hosts. Caveat, not changed here: the script is one file per login, written by whichever agent under that login updates last, so an agent on an older build that runs its own update would write its older script back.

## Revision 2
The new test removed a link with a direct filesystem call, which the publish gate refuses; it now uses SafeFsExecutor.safeUnlinkSync, as the test's cleanup already did. No product change.

## Seen before

- **Searched:** the restore-helper fix's record (upgrades/side-effects/shadow-restore-lock-error-named.md, 14 Dec), the watchdog's resolve_node history (#4428, #4489) and the Chief's ruling of 14 Dec that assigned this item.
- **Found:** 2026-12-14, the publish of a group failed because the Mini's publish check ran a Node release that refuses the helper's copy; reading the Mini's installed watchdog showed it would run the helper on another such release.
- **Differs:** the helper fix makes the copy work on every Node release tested; this change makes the watchdog run repairs on the node the agent's own server runs, so a later difference between system and server node cannot strand a repair the server's node would complete.

## Conclusion
A narrow change that makes the watchdog's repairs run on the node the agent itself runs.

## Second-pass review

**Reviewer:** SBU session (Echo), 14 Dec 06:22 PT, re-read of 314a3d05 on cbbe061b: CONCUR; the record is in the watchdog heal state keyed by label, with nothing in any agent home.

## Evidence pointers
- tests/unit/watchdog-agent-node.test.ts: the two functions taken from the shipped script on throwaway folders: healthy link used; recorded target used once the link breaks; machine list only when neither runs; relative targets never recorded; nothing written into the agent's home; override wins; both repair call sites and the healthy-pass record are in the script. A shell replica of every case passes on the Studio.
- Read on the Mini 14 Dec (named files): installed watchdog line 60 order, the watchdog launch file sets PATH only, and each agent's node link target and version.

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. No self-triggered controller is added or modified.
