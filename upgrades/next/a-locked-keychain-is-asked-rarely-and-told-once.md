# A locked keychain is asked rarely, and the fault is recorded

## What Changed

A locked Mac keychain no longer slows the agent down, and the agent records that the Claude accounts of that computer cannot be read.

## What to Tell Your User

If the password store of one of your Macs is locked, your agent stays quick, and its own list of faults says that the Claude accounts there cannot be read.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a locked Mac the keychain program was started again and again within seconds, on others only a few times. The program ends with 36 and no text for an entry that is refused, and with 44 for one that does not exist, also while locked.
