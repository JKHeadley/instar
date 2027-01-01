# A work card shows who owns it

## What Changed

A card on the work board can have one owner, a person of the team or the agent. An opened card shows the owner. The owner can hand the card on to somebody who may read it, and the record keeps who did it and when.

## What to Tell Your User

A work card can now show who owns it. Tell your agent who should own a card that has no owner yet, and it writes that down. There is no button for it yet. Owning a card gives no extra rights and sends nobody a message.

## Summary of New Capabilities

A work card can have one owner, a person of the team or the agent. `GET /work-board/cards/:id` gives `cardOwner` with the time and the author of the last change. The agent names the first owner, or hands on a card of its own, with a record of the kind `owner`. A paired phone of a team member can use `POST /mobile/work-board/cards/:id/owner`.

## Evidence

On the code before the change the seven planned cases fail on their assertions, and all of them pass with it. The cases cover: no owner; the agent or a person as owner; a handover by the owner; a handover by somebody else, refused; the agent, which may name the first owner of a person’s card but may not take it back; a handover to somebody without access, refused; two handovers from the same state, where every copy names the same owner; a team member who lost access, who gets the same answer as for a card that does not exist. One case starts the real server with paired phones, signs each request and takes the access away in between. In every case the approval state and the work of the card stay as they were, and no line is written into the conversation.
