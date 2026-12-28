# A very busy machine no longer leaves setup without a port

## What Changed

Setup finds a free port also when the machine is very busy; it no longer depends on the program lsof.

## What to Tell Your User

Setting up a new agent no longer stops with a message about missing ports when the machine is very busy.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The second try of two installer cases in a full test run on 28 December 2026. Replayed with a lookup that takes 3.5 seconds: the old code finds no port in five seconds, the new one finds it in 0.03. With real listeners on five kinds of addresses the taken port is passed over each time.
