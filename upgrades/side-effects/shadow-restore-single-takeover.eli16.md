# Shadow-install restore: one contender at a time takes over a dead lock (plain-English overview)

**Change class:** correction — corrects: observed: on the Studio's main check of 14 Dec the unit test "six restores racing for a dead run's lock: exactly one installs" saw two installs, the leftover race the original change recorded — surface: the restore helper's lock takeover (src/templates/scripts/instar-shadow-restore.mjs) and its unit test file

When an agent's private copy of Instar goes missing, a small helper puts the recorded version back. Several things can start that helper at the same moment, so it takes a lock first. If the lock was left by a run that died, the helper takes it over.

That takeover had a known gap. When three or more helpers raced for a dead lock, two of them could end up holding the lock and both install. A test that checks for exactly one install failed now and then on a busy machine, which happened on the main check this morning.

Now only one helper at a time may take over a dead lock. Any other helper that wants to take over at that moment stops and says another restore is running, as it already does. If a helper is killed in the middle of a takeover, the marker it leaves is cleared after a minute. Nothing else about the restore changes.

## Seen before

- **Searched:** the original change's record (upgrades/side-effects/watchdog-heal-keeps-version.md) and main's history for lock-takeover race fixes since November.
- **Found:** 2026-12-08, the original change (pull request 4428) recorded this race as a leftover and measured it happening in 1 of 40 trials with 8 racers.
- **Differs:** that change made the race rarer; this one removes it when the lock's owner has died.
