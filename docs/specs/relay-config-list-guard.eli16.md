# Telegram posts keep working, and never go to a guessed address

## What happened

Every agent session posts to its Telegram topic through one small script. Earlier today a safety improvement to that script was merged. It hides the agent's access token from other programs on the machine. While doing that, it also changed how the script reads the agent's settings file.

The new reading code assumed that one setting, the list of messaging connections, is a single block. On real agents it is a list. That made the reading code fail, and with it the script lost the address of its own server. It then guessed a default address where nothing was listening, so posts failed. We caught this on the Studio within three minutes of installing it and put the old version back.

## What changes

- The reading code now checks the shape of each setting before using it, so a list no longer breaks it.
- If the script truly cannot find its server's address, it now stops with a plain "not sent" message. It never guesses. A guessed address could belong to a different agent's server or another program, which would then receive the message and the token.
- The server address must be a plain number in the valid range; anything else is refused before sending.
- If the settings file is damaged but the session was told its own server's address when it started, the post still goes there, with a warning. Posts to the operator keep working through a settings glitch.
- When an agent updates, an installed copy of the broken version is replaced with this one.

## Safeguards

- The tests now use the real list-shaped settings that the earlier tests missed.
- The other reply scripts get the same token protection in a separate change.

## What you need to decide

Nothing. Undoing it means going back to the version from before this morning's change, not to the broken one.
