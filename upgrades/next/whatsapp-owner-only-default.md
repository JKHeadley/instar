# WhatsApp Setup Defaults To The Owner Only

<!-- bump: patch -->

## What Changed

Adding WhatsApp from the command line without naming who may message the agent used to print "Authorized: all users (no restrictions)". That was not what the agent actually did: an empty allowed list is read as "nobody", so every message, including the owner's own, was silently ignored, while the screen told the person the agent was open to anyone. The default is now the owner's own number (the phone number given when linking), the same default the setup wizard already used. With no phone number given, the list stays empty and the screen now says plainly that nobody can message the agent yet. Allowing everyone still works, but only when the person asks for it by name with "*", and the screen then says that anyone who messages the number can instruct the agent. Existing saved settings are not changed.

## What to Tell Your User

When you link WhatsApp, only your own number can give me instructions unless you tell me to allow other people. If you ever want anyone to be able to message me, you have to ask for that explicitly, and I will say clearly what it means.

## Summary of New Capabilities

| Capability | How to Use |
|---|---|
| Owner-only WhatsApp default | Adding WhatsApp with a phone number and no allowed list now allows only that number |
| Honest allowed-list summary | The setup output names the allowed numbers, says "nobody yet" for an empty list, and says "everyone" only for an explicit "*" |

## Evidence

The allowed-list check treats an empty list as deny-all and "*" as allow-all (src/messaging/shared/AuthGate.ts:75-79), and the WhatsApp adapter builds that check straight from the saved allowed numbers (src/messaging/WhatsAppAdapter.ts:268-281). Before this change the command wrote an empty list when none was given and printed "all users (no restrictions)" (src/commands/whatsapp.ts:102-104 and :147). The setup wizard already saved only the owner's number (src/commands/setup.ts:2534-2537). New unit tests in tests/unit/WhatsAppCli.test.ts check the default against the real allowed-list check for the owner, a stranger, an explicit list and an explicit "*".
