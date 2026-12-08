# Groundwork for one-tap everyday answers

<!-- bump: patch -->

## What Changed

This release teaches every machine to read two things that a later release will start writing, so no machine falls behind when it does. Work Board cards can now record that a person answered with one tap on their phone or with a Telegram button, and show it in plain words ("your phone (one tap)", "a Telegram button"). A new kind of shared record, the owner's Face ID confirmation of which key a phone signs with, is now accepted and checked on every machine: each machine re-checks the owner's signature, that the phone's key is still the active one, and that the record names this agent, and ignores the record otherwise.

Nothing writes either one yet. Every answer still asks for Face ID or the PIN exactly as before.

This release is the rollback floor for that later work: once one-tap answers are switched on, rolling a machine back below this release is not supported; fix forward instead.

## What to Tell Your User

Nothing changes for you yet. This update prepares your agent's machines for a coming change where everyday answers on your phone take one tap instead of Face ID.

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Work-card records read one-tap and Telegram-button answers | Read only; nothing writes them in this release |
| The `level1-endorsement` shared record is registered and verified on read | On wherever paired-phone keys replicate; the off switch is `multiMachine.stateSync.level1Endorsement.enabled: false` |

## Evidence

Unit, integration and lifecycle tests for the parser, the record and its verifying reader run on a booked test machine before the pull request opens; they are listed in the pull request.
