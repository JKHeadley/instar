# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Instar checks who can read a Telegram group before it starts a session if its earlier check expired or the owner marked the group private. The estimate excludes confirmed service administrator bots. If a private group gains another possible human reader, sessions use limited access.

## What to Tell Your User

When a session starts with limited access, Instar sends a startup notice. The first reply can proceed if Telegram delays the notice. If the owner is still the only person in the group and Instar can verify that, an expired check no longer causes the session to lose ordinary access.

## Summary of New Capabilities

Telegram session startup rechecks group privacy, accounts for verified bots, and explains when it applies limited access.
