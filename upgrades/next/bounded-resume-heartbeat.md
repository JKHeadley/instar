<!-- bump: patch -->

## What Changed

The resume heartbeat checks transcript availability asynchronously and preserves existing mappings when filesystem checks time out. The server's slow-call log can also identify unusually slow filesystem checks in the registry heartbeat, session monitor and message-store housekeeping.

## What to Tell Your User

A slow transcript lookup no longer holds up requests to the server while the heartbeat checks whether a conversation can resume.

## Summary of New Capabilities

Operators can correlate slow filesystem checks with server pauses using the existing diagnostic log. Entries include the timer, elapsed time and limited path metadata.

## Evidence

The M5 onset capture found the main thread in a synchronous filesystem check inside a timer callback. The change covers that class of blocking and adds attribution. The exact callback involved in the incident remains unverified.
