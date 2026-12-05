# Removing an Antigravity account now removes both of its sign-ins: Plain-English Overview

> The one-line version: when you take an Antigravity account off a machine, Instar now deletes both of the places where that account stays signed in, unless another account shares them.

## The problem in one breath

Antigravity is Google's coding tool, and Instar can run sessions through it. On each machine, an Antigravity account keeps its sign-in in two folders side by side: one for review work and one for real work. When you removed such an account from a machine, Instar deleted only one of those folders. The other still held a working sign-in, so the account was not really gone from that machine.

## What already exists

- **Account removal on every machine.** When an account is taken out of the shared account pool, each machine deletes its local copy of that account's sign-in. This already worked for Claude, Codex and the other engines.
- **Protected folders.** Instar refuses to delete your home folder, any folder above it, or an engine's default settings folder such as `~/.claude`.

## What this adds

For an Antigravity account, Instar now deletes the whole account folder, so both sign-ins go with it. It widens the delete this way only when the folder's own name marks it as an Antigravity account folder, and only when no other account in the pool uses it. If either check fails, or if the account list cannot be read, it deletes exactly what it deleted before. The protected-folder check runs on the wider folder too.

## The safeguards

- Instar never opens or reads the sign-in files; it only deletes them along with their folder.
- Claude, Codex and the other engines are not affected: for them, the same single folder as before is deleted.
- Unit tests cover the widened delete, a folder name that does not mark an account folder (deleted exactly as recorded, never its parent), a shared folder that stays narrow, and the other engines being unchanged.
