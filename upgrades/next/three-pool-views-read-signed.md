# Three pool views show the other machines again

## What Changed

The pooled views of decision quality, decision records and agent pairings asked the other machines with the asking machine's own access token. Machines no longer share tokens, so they refused. These three reads now go over the signed connection between the machines.

## What to Tell Your User

If your agent runs on several machines, the overview of how well its decisions turned out, and the list of agents it is paired with, include the other machines again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 all three views named "HTTP 403" for two machines. Tests with two servers that hold different tokens show each view with the other machine's rows and no token sent. Every machine needs this version; one that lacks it is missing from the views until it is updated.
