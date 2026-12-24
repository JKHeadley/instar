# The shared evidence log keeps enough history for a 30-day reading

## What Changed

Features that are still being proven write what they did to one shared log. The log kept 8 full files of 10 MB. As more features write to it, 8 files came to hold only 28 days, while many readings need 30. It now keeps 16.

## What to Tell Your User

I now keep a longer record of how features still on trial behave, so I can judge them over a full 30 days. It takes at most about 80 MB more disk space.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-23 the maturation ladder of one machine showed 89 numbers across 87 features without a value, each because the log covered 28.1 days. The first file had been dropped that morning. A unit test makes the real writer rotate and counts the files it keeps. The change has not yet run on a live server.
