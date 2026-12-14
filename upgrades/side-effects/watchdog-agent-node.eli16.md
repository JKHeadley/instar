# Watchdog: repairs run on the agent's own node (plain-English overview)

**Change class:** correction — corrects: observed: on 14 Dec the Mini's watchdog would start the shadow-restore helper with /usr/local/bin/node (v26.10.0), the first system node it finds, while that agent's own server runs nvm v24.14.1; v26.10.0 refuses the helper's folder copy, so the watchdog's restore failed where the server's own node would have passed — surface: src/templates/scripts/instar-watchdog.sh (which node runs a repair), its pin in scripts/blocking-decision-surfaces-baseline.json, and a new unit test

The watchdog is the small background checker that repairs an agent when something goes missing. To run a repair it needs a copy of Node, and it used to grab the first one it found in the usual system places. On one of our machines that was a different Node version from the one the agent itself runs, and that version could not complete one repair the agent's own version handles fine.

Now the watchdog uses the agent's own Node first. If that has gone missing, it uses the one the agent was last seen working with, and only then the system ones. It does not help an agent whose own Node is the problem; the restore-helper fix covers that.

## Seen before

- **Searched:** the restore-helper fix's record (upgrades/side-effects/shadow-restore-lock-error-named.md, 14 Dec), the watchdog's resolve_node history (#4428, #4489) and the Chief's ruling of 14 Dec that assigned this item.
- **Found:** 2026-12-14, the publish of a group failed because the Mini's publish check ran a Node release that refuses the helper's copy; reading the Mini's installed watchdog showed it would run the helper on another such release.
- **Differs:** the helper fix makes the copy work on every Node release tested; this change makes the watchdog run repairs on the node the agent's own server runs, so a later difference between system and server node cannot strand a repair the server's node would complete.
