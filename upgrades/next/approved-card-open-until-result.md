# An approved card stays open until its result is recorded

## What Changed

An agent could write its evidence on a Work Board card that still waited for approval. The Approve tap left that evidence valid, so a done claim right after the tap could close the card although nothing said how the approved work turned out. This concerned cards whose done items the agent may confirm itself. The early evidence is still stored and shown, but a done claim now needs evidence written after the approval that is in force.

## What to Tell Your User

When you approve a card, it stays open until I have recorded how the work turned out. You do not need to tap anything extra.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Run on a Windows machine with today's code: exactly the seven new cases about evidence written before an approval fail, and the other 216 cases in the same six files pass. Run on a Windows machine with the change: all 448 cases in 15 files pass, none skipped, no-silent-fallbacks included. No such card was found on a real board.
