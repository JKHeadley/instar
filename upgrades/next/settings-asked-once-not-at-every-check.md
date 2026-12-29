# A machine seen online is not asked for all settings each time

## What Changed

Machines ask each other for conversation settings every ten minutes instead of about twice a minute.

## What to Tell Your User

If you use your agent on several computers, they now send each other less, which helps on a slow or metered line. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: how much two machines send each other in an hour for conversation settings, measured with the same tool before and after. Without the change one case fails on its assertion: the server asks for all settings at every presence check. The other case cannot run without the repair, because the method it tests is new. The traffic measured between two machines came to about one question every 18 seconds, where the regular round makes one every five minutes for the pair. With the change, a machine seen online five times in a row is asked once, the regular round asks it as before, after a round that it did not answer it is asked at once when it is seen again, and a machine that is online but never answers gets one extra question for each missed round, also when several checks come side by side. The size of one full round was measured beforehand; only the pace of the online check explains that traffic.
