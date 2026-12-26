# A card can be approved with the wish not to be asked again about this kind of question

## What Changed

A card for everyday work can carry the kind of question it asks. On the Work page the owner can approve it with a second button, "Approve, and don't ask me again about this kind", change the phrase first, and take the wish back later. Agents read these wishes before they open a new card.

## What to Tell Your User

When I ask you to approve everyday work, the Work page may now show a second button under Approve: "Approve, and don't ask me again about this kind". You can change the phrase above it first. It is a wish about questions and gives me no new rights: whatever needs your approval still comes to you as a card. You can take it back on the same card. Every tap on an opened card now says "Done." or why it was refused, at the foot of the page. The iPhone app shows the ordinary button for now.

## Summary of New Capabilities

- `POST /work-board/cards` takes `askKind`, one short line that names the kind of question.
- `GET /work-board/lessons` and the answer to a new card carry `stopAsking`: the wishes in force, each with its card and date.
- The Work page has the second button, and "Ask me about this kind again" on a finished card.

## Evidence

Tried with made-up cards and seen in Chrome at two sizes on 26 December 2026. No time was measured. New cases cover the phrase as shown and as changed, every kind of card that must not offer it, a phrase in force on another card, the title of that card kept from a team member, the refusal from a phone, taking it back while the work runs and after it is finished, the history of the card, an older version beside a newer one, a restart, and the answer to a tap that stays readable after the confirm step has taken the place of the card. Forty-nine of them fail without the change.
