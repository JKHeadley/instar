# A failure case is cleaned once, not once for each of its episodes

## What Changed

Your agent did the same cleaning work many times over and stood still for up to two thirds of a second. It now does it once.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With a made-up store of 120 cases and 787 episodes one pass took 164.9 milliseconds before and 77.9 after (median of three). The output was the same byte for byte. How much is saved in use has not been measured. Tests with none, one and twelve episodes: the entries are the same byte for byte as before; made-up secrets in the case and in the episode do not appear; a damaged case is still left out; the case is read once per pass, in the next pass again.
