<!-- bump: patch -->

## What Changed

An approved phone's status answer now includes the agent's list of exact stop words, the same list the dashboard's pending sends already receive. The Android app uses it to hold a saved message that is exactly a stop word, instead of sending it later by itself.

## What to Tell Your User

If you send "stop" from your phone while it is offline and it can't go right away, the phone keeps it and asks you to send it again yourself. A stop that arrives late could stop a session you never meant to stop.

## Summary of New Capabilities

`GET /mobile/device` answers an active phone with `stopPhrases`, the server's canonical exact stop set. Pending, expired or revoked phones do not get it. No settings change.

## Evidence

The pairing-routes integration test checks that a pending phone gets no list and an approved phone gets exactly the server's canonical set.
