# The Secret Drop helper knows the default port

## What Changed

An agent on a default installation can fetch a dropped secret again. Before, the helper stopped because no port was written in the settings.

## What to Tell Your User

Nothing. The helper is renewed with the update.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The helper of both versions, started by hand on 25 December 2026 in a made-up folder, with the request replaced inside it. No port in the settings: before, it stops; after, it asks 4040. A port in the settings: the same in both. Settings that are not JSON, and an empty port: both stop and ask nothing. Six cases, each with the helper as a program of its own; no real submission and no server is asked. One fails without the change: settings without a port. Five pass before and after and hold what must not move: a port in the settings, INSTAR_PORT first, missing settings, settings that are not JSON, and an empty port.
