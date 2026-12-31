# One setting keeps every stored file of the app conversations

## What Changed

A new setting, off by default, keeps every stored file of the app conversations on a machine. While it is on, neither a removed file nor an unused one is deleted from the store. The health answer says whether it is on.

## What to Tell Your User

Nothing changes for you. Your agent can now pause the clearing of stored files on one of its machines when it is asked to keep everything.

## Summary of New Capabilities

The setting `mobilePairing.native.media.keepStoredFiles` keeps every stored file of the app conversations on a machine. The health answer says under `appMedia.keepStoredFiles` whether it is on in the running server.

## Evidence

To be looked at after the installation: the health answer of every machine that uses the setting must say true after the start. The cases run the real store and the real server with invented files. They cover a removed file and an unused file older than seven days, passes one after the other, a start with the setting already on, a second start with it, the first start without it, and the health answer of a server with the setting and of one without it.
