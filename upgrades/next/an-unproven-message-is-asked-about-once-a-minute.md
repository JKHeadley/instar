# An unproven message is asked about once a minute, not every 15 seconds

## What Changed

A delivered message whose reading cannot be proven is asked about once a minute instead of every 15 seconds.

## What to Tell Your User

Messages arrive as before. My server spends less time on looking again at messages whose reading it cannot prove.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the share of single message reads in the record of standstills is read once and compared with the hours before. Four rounds within a minute now make one look and one file read instead of four, and the proof is found in the round after the minute. A message acknowledged in between is left alone, one whose time runs out ends in the next round, a clear "not read" is asked about in every round, and a new start asks at once.
