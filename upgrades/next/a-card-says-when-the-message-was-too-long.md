# "Make a card" says when the message was too long for the card

## What Changed

"Make a card" in the dashboard now tells you when a message is too long for a card, and how many characters are missing.

## What to Tell Your User

If you see the note, shorten the text or add what is missing in your own words. The message itself is not changed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped form of both versions in Chrome on 25 December 2026, made-up text. A message 19 characters too long: before, 19 characters missing and nothing said; after, the note names the 19. An emoji on the border: before, cut in half; after, left out whole. A message of exactly 4,000 characters: no note in either version. One card saved in each version against a stand-in for the server: the same 4,000 characters and the same link to the message. Eight cases. Three fail without the change: a message one character too long, said in the open form; a message 18 characters too long, with the number, and the card still linked to its message; an emoji on the border. Five pass before and after: a message of exactly 4,000 characters, with no note, and the four older cases.
