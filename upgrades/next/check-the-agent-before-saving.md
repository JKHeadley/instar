# An incomplete message address is caught before the message is saved

## What Changed

A sender who leaves out the agent name learns what to supply before the service saves anything.

## What to Tell Your User

If your agent gets this answer, it can fill in the name and send the message again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 18 December 2026 described a saved message followed by an error while the service tried to describe the missing recipient. The request goes through the send route with an omitted name, empty text, spaces, a number and a null value. The case checks that the store receives no write, no session receives a message and the answer names the missing field. Nearby cases cover valid addresses and unknown names. One case is expected to fail without the change.
