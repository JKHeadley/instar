# Shadow-install restore: a lock error is named, not reported as a busy restore (plain-English overview)

**Change class:** correction — corrects: observed: a reviewer of the shadow-restore race fix (14 Dec) found that a disk or permission error while taking the restore lock was reported as 'another restore of this install is running' — surface: the restore helper's refusal message (src/templates/scripts/instar-shadow-restore.mjs), its unit test file and its pin in scripts/blocking-decision-surfaces-baseline.json

When the helper that restores a missing install could not take its lock, it always said "another restore of this install is running". That was true when another restore held the lock, but the same words appeared when the real problem was a disk or permission error. Anyone reading the log would wait for a restore that was never coming.

Now, when an error stops the lock, the helper says so and names the error. When the lock really is busy, it says what it said before. In both cases it still refuses the same way and changes nothing.

A second fix travels with it. When the helper restores from a local copy, it first makes an empty folder and then copies into it. The newest Node version on one of our test machines refused that copy, so the repair failed there. The helper now copies the folder's contents one item at a time, which works on every Node version we checked.

## Seen before

- **Searched:** the shadow-restore race fix's review (pull request 4702, 14 Dec) and the original change's record (upgrades/side-effects/watchdog-heal-keeps-version.md).
- **Found:** 2026-12-14, the reviewer of pull request 4702 noted that an error in the new takeover folder is reported as a busy restore, and the original takeLock (2026-12-08) already turned any lock error into the same busy refusal.
- **Differs:** this change keeps the same refusal (exit 3, nothing changed) and only names the error, for both the old and the new error paths.
