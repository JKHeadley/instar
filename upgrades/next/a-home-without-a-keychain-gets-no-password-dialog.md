# A home without a keychain gets no password dialog

## What Changed

On a Mac account without a keychain the server starts without a password dialog; a vault is never written under a new key while its own key is out of reach.

## What to Tell Your User

On a Mac account that has no keychain, starting your agent no longer opens a password window. Your saved secrets are never locked under a new key by mistake.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The system log of 28 December 2026: the tool of macOS looked an entry up, wanted to store it, found no default keychain and asked for one. In an empty home the question for the default keychain is answered at once and without a dialog.
