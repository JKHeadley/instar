# A test machine whose repair cannot succeed now stops at once: the plain version

**What this is.** Instar keeps a line of test machines on the same version as the lead machine, and repairs any machine that falls behind. If a repair fails the same way twice at the slowest retry step, the test line decides that the repair cannot succeed and stops trying. This is called a permanent failure. A person can then tap "Restart repair" on the dashboard's Machines page.

**What was wrong.** An acknowledgement means "keep repairing for the next 24 hours". A person can write one by tapping the button, and since the tell-after change the test line writes one itself after a flapping trip. When a permanent failure happened inside those 24 hours, the old acknowledgement stayed in force. The machine read "acknowledged" and tried once more, and the dashboard treated the machine as acknowledged, so it did not show the "repair is stopped" card until the acknowledgement ran out. A reviewer (Small Failures) spotted this while reading the tell-after change.

**What changes.** When the permanent-failure stop is set, any acknowledgement for that machine is cleared in the same step, both on the repair record and on the machine's record. The stop then holds at once, and the dashboard shows the stopped card straight away.

**What stays the same.** A fresh tap on "Restart repair" still clears the stop and starts repair again. Retry spacing, the failure count and every notice are unchanged. Nothing else reads these acknowledgements differently.

**Safety.** The change only takes away a stale "keep going" after the system has decided the repair cannot work. It cannot start a repair, loop, or touch anything outside the test line's own records. Undoing it is a one-commit revert.

**What you need to decide.** Nothing. It is a small correction found in review.
