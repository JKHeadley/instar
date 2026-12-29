# Chats can stand under their project, and the owner decides

## What Changed

A chat can stand under its project although it was opened long ago. A move of the owner shows at once.

## What to Tell Your User

Your chats can now stand under the project they belong to, also the older ones. Your agent places only chats that have no place yet. Where you have put a chat yourself, or taken it out, it stays that way. If you move a chat, you see it at once. You can always move it again, and your agent can take its own placements back.

## Summary of New Capabilities

The agent can place chats under their project in batches of at most 50 (POST /chief-of-staff/placements), take a chat or a batch back (POST /chief-of-staff/placements/undo) and list the batches (GET /chief-of-staff/placements).

## Evidence

A batch reads the history of places once and writes at most 50 small records. The lists read the same record as before. Two existing cases and two new test files fail without the change. The cases use invented chats. They cover a chat the owner placed, one he removed, a change of his that still waits, a parent without a project, two parents for one chat, a second run that changes nothing, a batch taken back after he moved one of its chats, two moves that arrive in the wrong order two seconds apart, moves he cancels in either order, a move the shared graph refuses for good, a record that cannot be written at that moment, and hidden chats. One test drives the real page route and the real sealed queue while the shared graph is not open.
