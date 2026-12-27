# An update replaces the app reply script of November again

## What Changed

An update replaces the script with which the agent answers app messages only if it recognises the installed copy as a version it delivered. The version delivered between 6 and 18 November 2026 was missing in that list, so it was taken for a person's own work and never replaced, and the server started no session for an app message. The version is now known. The check that compares every delivered version with the list covers the app script as well, not only those for Telegram and Slack.

## What to Tell Your User

If messages from the app were not answered on a computer that was set up or updated in the middle of November, they are answered again after this update. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen on 27 December 2026 on two computers of one agent: the script of 6 November was still in place, with the current one beside it. Compared over the whole history: one of seven earlier versions of the app script was missing; for Slack, Telegram and the script between agents none was. The new case fails without the added version and passes with it.
