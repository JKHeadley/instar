# A scheduled job's last words and alerts are no longer lost

<!-- bump: patch -->

## What Changed

When a scheduled agent job ended cleanly, its terminal closed before the scheduler read it. The run was stored without output, and an alert or a note for the next run in the job's last message was dropped. The scheduler now takes that last message from the job's transcript when the terminal is gone, as the email report already did. The alert of a job without its own topic goes to the shared alerts topic instead of opening a new one.

## What to Tell Your User

If one of your scheduled jobs says that it needs you, that message now reaches you. Jobs with nothing to report stay as quiet as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one machine, 1,139 of 1,161 successful agent-job runs in seven days were stored without output (24 December 2026). For all 12 runs whose session record was still there, the last message was in the transcript. Tests show an alert and a note kept after the terminal is gone, and no message for runs without an alert.
