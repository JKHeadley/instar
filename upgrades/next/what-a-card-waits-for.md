# A work card shows what it is waiting for

## What Changed

A card on the work board can name other cards it waits for. An opened card shows them as links, and the other card shows who is waiting for it. Finished cards drop out of both lists.

## What to Tell Your User

An opened work card can now show which other cards it waits for, and which cards wait for it. Tell your agent which card waits for which and it writes that down. The lists only inform: they stop and start no work.

## Summary of New Capabilities

A work card can name other cards it waits for. `GET /work-board/cards/:id` gives `blockedBy` and `blocks` with the cards the reader may see. An agent with access to the whole board sets a link with a record of the kind `blocked-by` and removes it with `unblocked`.

## Evidence

On the code before the change the four planned cases fail on their assertions, and all of them pass with it. The cases cover: one link, two links, no link; the other card finished and opened again; a link removed; a card that waits for itself, which is refused; two computers that set opposite links at the same time, which both stand on both computers; a reader who may see only one of the two cards and gets exactly the card he got before the link; a card that the agent keeps for itself, whose links a team member does not see in any direction. In every case the work and the approval of the card stay as they were. In the browser a tap opened the right card at both widths.
