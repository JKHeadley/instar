# A work card can show where the work went

## What Changed

The agent can put away its own eligible started internal work by recording a reason and where the work now stands. A previous handoff can require a destination even on a card that looks unstarted. Personal edits and personal ownership block ordinary withdrawals too.

## What to Tell Your User

Open a card the agent put away to read why. If another card holds the work, follow the link to it. Earlier evidence stays on the original card.

## Summary of New Capabilities

An agent may use POST /work-board/cards/:id/records with kind archive, reason and destination for its own eligible started internal work. Give another card identifier or describe the plan or evidence. Use unarchive to restore it.

## Evidence

Compare the old and new behavior for the same card. Count refused writes, read the evidence after replay and restore, and check the destination from the opened card. The unit cases exercise replay, restore, delayed approval, holds, ownership, dependencies and peer reports. The route cases check missing and invalid destinations. The server lifecycle case checks the actual reader gate.
