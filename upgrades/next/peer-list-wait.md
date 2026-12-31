# Shorten list waits when a computer answers intermittently

## What Changed

Remember the last silence separately for each computer, even after a quick reply clears the retry delay. With no saved page, allow up to 400 milliseconds after one silence. Once the computer answers again, allow up to two seconds until ten minutes after the last silence. Keep any shorter deadline already in effect.

## What to Tell Your User

Lists such as Needs You and Accounts can open sooner when one computer keeps dropping out. You do not need to change any settings.

## Summary of New Capabilities

Lists such as Needs You and Accounts can open sooner when one computer keeps dropping out. You do not need to change any settings. If a computer is still answering, some of its items may be missing. The request continues in the background, and a later update can show those items.

## Evidence

In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied. The tests cover the first silence, a quick recovery, another slow reply, the ten minute boundary, eleven minutes without a reply, a saved page and a computer leaving the pool. A held response exercises the live list route. Separate tests cover a replaced session, a close without the session identifier and a restart of a session that has ended.
