# The line under a session message says what is true now

## What Changed

On the Sessions page, "Sending…" goes away when your message has arrived, and the reason of an unsent message stays until you try again.

## What to Tell Your User

If the line says "Not sent", your text is still in the box. Send it again when you like.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, made-up sessions. Message confirmed: before, "Sending…" stays; after, the line is empty. Message refused, then the connection breaks and returns: before, the reason is gone; after, it still stands there. Ctrl + Enter while the connection is away: after, the reason is still there when it is back. Eight cases. Six fail without the change: a confirmed message, one whose fate nobody can tell, a refused one over a break of the connection, a try while the connection is away, a try before the machine has answered, and a key that did not go. Two pass before and after: a break with nothing unsent, and typing that is switched off.
