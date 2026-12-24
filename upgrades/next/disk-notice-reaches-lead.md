# A low-disk notice from a machine with its own token reaches the lead again

## What Changed

Each machine of an agent watches its own disk, and the lead machine sends the notices of all of them. The lead read the other machines with its own access token. Machines no longer share tokens, so they refused, and their notices were never sent. The lead now reads them over the signed connection between the machines, and confirms a sent notice the same way.

## What to Tell Your User

If one of your other machines runs low on disk space, I can tell you again. Before, such a warning could stay on that machine without anyone seeing it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 23 December 2026 the disk view of the lead showed "HTTP 403" for two of its machines. Tests with two servers that hold different tokens show the notice is posted once and confirmed. It was not shown with a real low disk. Every machine needs this version; until then nothing changes for the machine that lacks it, except that a machine which shared the token is not read until it is updated.
