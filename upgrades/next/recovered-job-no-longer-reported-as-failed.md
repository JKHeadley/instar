# A job that has recovered is no longer reported as failed

## What Changed

When a scheduled job finishes well after an alert about it could not be delivered, the health report stops listing it as failed at once, instead of after up to 30 minutes. The history keeps the entry.

## What to Tell Your User

A scheduled job that has recovered is no longer listed as failed in the health report.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, on the code before the change with made-up stores: one alert that cannot be delivered, then a success. No alert is pending any more, and the health report still counts the entry. With the change it counts none, and the history keeps the one entry with the time at which it was over. Twelve new cases with a made-up job and a stand-in for the messenger that fails once. A finished session, a finished script job and a finished run of the script runner each close the entry. The success of another job leaves it open, its own closes it, and the history keeps it. An error while closing it does not turn a finished job into a failed one. These five are planned to fail without the change. Seven are controls: six events that are no recovery leave the entry open, and an attempt to send that fails only after the recovery opens nothing.
