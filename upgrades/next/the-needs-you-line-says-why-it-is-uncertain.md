# The Needs-you line says that some checks are incomplete

## What Changed

If some places could not be checked and nothing was found in the others, the Needs-you line now says "Some checks are incomplete". Before, it said "Nothing found so far".

## What to Tell Your User

Nothing to do. Open the line to see which places did not answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 26 December 2026, with a made-up answer: no request found, two places not checked. Before: "Nothing found so far", closed and open. After: "Some checks are incomplete" in both, and the opened list names the two places. At 390 pixels the closed line fits without being cut. The other parts of the page got no data in this trial, so they say that they could not be read. Two new cases. One fails without the change: a zero with a missing place says so, open and closed. The other passes before and after: a complete zero stays hidden, and a count above zero keeps its words when a place is missing.
