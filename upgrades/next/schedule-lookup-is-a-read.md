# Looking up an existing schedule no longer asks for approval

## What Changed

A session on Codex can look up the schedules it already has. That call, `mcp__codex_apps__automations__peek`, only shows them. Instar did not know the word "peek", took the call for a change and asked for approval. The exact name now stands in the short list of calls that only read. Every other schedule call that asked before still asks.

## What to Tell Your User

I no longer need an approval just to look at a schedule that already exists. Changing or deleting one still needs it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 at 22:17:19 PT the approval record of one machine holds this call, with empty input, as a change. The old and the new classification were compared for 195 names with three inputs each: only this one name changes. The change has not yet run on a live server.
