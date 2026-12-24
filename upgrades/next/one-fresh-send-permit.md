# A reply is not held because the server stood still for a moment

## What Changed

A send permit lasts 250 milliseconds. When the server stood still for longer, the permit ran out and a healthy message was held, only to go out later. The server now takes one fresh permit first. It passes the same checks, and a second miss holds the message as before.

## What to Tell Your User

My replies are less often delayed when I am busy.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 23 December 2026 between 10:43 and 12:14 Pacific three outgoing messages were refused a permit seven times and arrived 8, 38 and 71 seconds late.
