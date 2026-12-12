<!-- bump: patch -->
## What Changed
On macOS, the Disk Steward's free-space levels and the app-media upload floor now count space the system reclaims on demand. That means local Time Machine snapshots and system caches, which macOS reports as "available for important use". Before, both read plain free space only (statfs bavail). A Mac holding the owner's hourly snapshots could read 48 GB free while the system reported about 200 GB usable. The steward then called a healthy machine critical, and uploads to the app were refused.

The system figure is read in the background through the stock JavaScript-for-Automation bridge and cached for ten minutes, so no caller waits on it. Plain free space is still read every time. It is reported alongside as `plainFreeBytes`, with `freeSource` saying which figure the levels used. Plain free space is used whenever the system reading is missing, failed, stale or impossible. Other platforms are unchanged.

Anything that decides whether a test run may start still reads plain free space. That stays until it is shown that macOS releases purgeable space fast enough while a full run is going.

## What to Tell Your User
On Macs with Time Machine, the disk watcher no longer raises false "disk nearly full" alarms or refuses app uploads because of snapshot space the Mac frees by itself when needed. You do not need to do anything.

## Summary of New Capabilities
GET /disk-steward now also reports `plainFreeBytes` (plain free space) and `freeSource` (`important-usage` or `plain`) next to `freeBytes`.

## Evidence
M5, 2026-12-06 13:50: statfs free 48.3 GB, below the 5% floor of 49.7 GB, so the steward marked it critical and uploads were refused. The same moment, macOS reported 199-201 GB available for important use. The JXA read takes about 0.12 s and was tested on two Macs. Unit tests cover both sides of the decision: plain only gives critical, the important-usage figure gives ok. They also cover the fallbacks (not macOS, first read, failed probe, stale reading, impossible value, unreadable volume) and the shared reader on a real volume.
