# A progress check that could not be made is on record

## What Changed

The project page says that the last check could not read the evidence, and why. A project that was last seen moving says so after a day of failed checks instead of staying on Moving.

## What to Tell Your User

If your agent cannot check one of your projects, the project page now says so. Asking for an update gives the same plain answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A run of failed checks stores its first two records and then one a day, because these records are never deleted. Without that limit a project would add one every half hour. Seven cases in five existing files fail without the change. A project is checked, then its evidence becomes unreadable: the failed check is on record, the last real check stays the last one, it is tried again after thirty minutes and not before, and the third failure in a row stores nothing more that day. When the evidence is readable again, the ordinary verdict returns. The reasons for a failure stay apart, and a project of another machine leaves no record. A failed check does not take back what waits for the owner and does not take a finished project off the list. A project last seen moving keeps that word after one failure and loses it after three days of them. A running test server shows the sentence on the page.
