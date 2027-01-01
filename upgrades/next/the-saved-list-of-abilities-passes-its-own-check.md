# The saved list of abilities passes its own check

## What Changed

The list of what your agent can do carries a signature. The check of this signature now passes when nobody changed the list. Before, fields without a value were signed but not saved.

## What to Tell Your User

Nothing to announce. After the update the log may warn once more, because the old list still carries the old signature. When the list is renewed, it is signed anew.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the main branch exactly 2 of the 151 cases in the two test files fail: a list with empty fields does not pass its own check after saving, and renewing a list signed by the older version does not end the warning. With the change all 151 pass. The cases save a real file and read it again. A list with empty fields, also inside a row of values, passes. The same list with one changed entry does not. A list signed the old way gives one warning at the next renewal and none at the one after it.
