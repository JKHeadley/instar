# Several updates in a day are no longer reported as a flapping test machine

## What Changed

The lead machine watches whether each test machine runs the same version. An update that changes the test program puts the lead ahead for a few minutes until the test machine follows. More than three such episodes in 24 hours were reported as "flapping in and out of the verify line". A quick catch-up, at most 15 minutes, with no failed repair and with the version as the only difference, is no longer counted, as long as the machine fell behind on that lead version only once. Everything else counts as before.

## What to Tell Your User

If I am updated several times in one day, I no longer raise an alarm about test machines that simply followed each update.

## Summary of New Capabilities

None. One false alarm is gone; the alarm itself stays.

## Evidence

On four days in a row the alarm came during ordinary updates. In the lead's own record, the latest 17 closed episodes of each of two test machines all had the version as their only cause and no failed repair, and closed after 59 to 306 seconds. The new test with six updates in a day is red without the change. Not yet observed on a running lead.
