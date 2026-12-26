# The paired project replay gives the same single results at any hour

## What Changed

The comparison between the project replay and the older idle script uses a fixed time for each fixture. Six new cases check every fixture by name.

## What to Tell Your User

Nothing to do. Only a test changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The compared script accepts a stated time only later on the same day and at most 18 hours ahead. A checkpoint at 11:59 pm therefore counts from 05:59 until midnight. With the old probe, two of the six new cases fail: just after midnight Pacific on a computer set to Pacific time, and at noon Pacific on one set to Tokyo time. The six new cases set the clock of the computer just before midnight, just after it and at noon, each with two time zones, and compare all six fixtures by name. They run with the script itself when it is there and otherwise with a small stand-in that has the same rule for a stated time. A run with the script itself on 26 December 2026 passed all 119 cases of the file, none skipped (receipt scr-jhourfreeSG-53329aca).
