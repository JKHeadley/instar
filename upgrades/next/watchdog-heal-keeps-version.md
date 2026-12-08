<!-- bump: patch -->

## What Changed

When an agent's installed copy of instar goes missing, the watchdog, the boot wrapper and the server's startup check used to reinstall it themselves. Each could end up on a different version from the one that was running, often simply the newest release, without going through the update checks. Now all of them use one small restore helper kept beside the boot wrappers. It puts back exactly the version that was installed, either from a matching backup copy on the machine or, for a published release, from the registry at that exact version. If it cannot do that, it changes nothing and the watchdog reports that the agent is down. Backup copies are only read and copied, never moved, and a broken install is set aside rather than deleted.

## What to Tell Your User

Nothing to do. If one of my installs ever goes missing, I now put back the same version I was running, instead of quietly switching to another one.

## Summary of New Capabilities

- Restoring a missing install keeps its recorded version, or refuses and reports.

## Evidence

Unit tests run the helper against test folders with a recording stand-in for npm. An integration test runs the real watchdog repair step and checks it refuses a development build with no copy and restores a published release exactly.
