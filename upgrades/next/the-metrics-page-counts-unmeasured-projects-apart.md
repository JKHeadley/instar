# The metrics page counts projects without numbers apart and names the day a number belongs to

## What Changed

The metrics overview no longer counts projects without numbers as if they had fallen behind. It shows all groups in one bar, and each number says which day it belongs to.

## What to Tell Your User

Nothing to do. A project can name the day of its first number with firstOn.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The page asks the server exactly as often as before. The groups are counted from the answer that is there already. The day of the first number is compared with the calendar, so 29 February of a year without one shows nothing instead of 1 March. Only an exact midnight counts as the end of a day; half a minute later is its own time. Four cases cannot run without the change, because the functions they test are new: the groups, the day of a midnight count, the day of the first number, and the words for a project without a list of numbers. One fails on its assertion: the metrics page belongs to Work in the menu. The groups are tested with seven invented projects in all four states of the server; every one is in exactly one group and the sum is the number of projects. A count at midnight names the day before, and one minute later it is measured today.
