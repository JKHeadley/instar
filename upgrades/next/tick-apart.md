# The way back to an older version is no longer refused for unrelated changes

## What Changed

The server may only go back to an older version while messages are being delivered if both versions treat the delivery records the same. For that it compares whole methods that name these records. The regular look at all sessions named them in a few lines at its end, so every change to that long method counted as a change to the deliveries. These lines now stand in a method of their own. What they do, and when, is unchanged.

## What to Tell Your User

If a new version causes trouble, I can go back to the one before in more cases than until now.

## Summary of New Capabilities

None. An existing safety comparison refuses less often without a reason.

## Evidence

Of twelve steps from one installed version to the next, seven were refused, two of them only because of this method. With the change both of these count as the same; a step with a real change to the deliveries is still refused. On the compiled file the part that counts falls from 219,642 to 167,395 characters.
