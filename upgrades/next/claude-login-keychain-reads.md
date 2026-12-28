# Routine Claude checks use the login keychain on Mac

## What Changed

Routine Claude usage checks and account discovery now look in the Mac login keychain. A first installation with no saved entry stays quiet.

## What to Tell Your User

If you use the standard login keychain, you need do nothing. If you keep your Claude login only in another keychain, it may disappear from account discovery and usage checks. Renewal still writes to the default keychain. With a different default, a later check may miss the renewed sign-in.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: count password dialogs that stay open longer than ten minutes over the next two days. The aim is zero. The tests use a simulated keychain command to check the account lookup, fallback, absence, refusal and a quiet first installation.
