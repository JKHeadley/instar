# The leading machine says so when no other machine could take over and answer

## What Changed

If no other computer could take over and answer you, I say so in one line, with each computer and its reason.

## What to Tell Your User

If your agent runs on several computers, it checks all the time whether another one could take over and answer you. If none could for fifteen minutes, you get one line that names each computer and why. It closes by itself. Where the guard is off, nothing changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

GET /pool/failover-gap on the leading machine shows every other machine with yes, no or unknown and its reason. Another session compares that with what is really set up, within fifteen minutes of the installation. The cases run the real detector and wiring: three machines online of which none may lead, one ready machine, a short break, an older version, a stale and an odd report, a closed line, a single machine, a change of the leading machine, and practice mode. Without the repair 13 of the 14 wiring cases fail.
