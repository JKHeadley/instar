# "It's waiting in your app" must come with the exact link: the plain-English version

> The one-line version: when an agent tells you something is waiting for you somewhere else (the app, a card, Needs you), the message has to carry the link to that exact item, and the item behind the link has to really be waiting on you.

## The problem in one breath

On 29 November an agent told Justin an approval was "waiting in your app". There was no link, and in fact there was nothing waiting at all. Justin looked in the Mac app, found nothing, and said this is an Instar failure and an Instar rule, not one agent's habit.

## What already exists

Instar already has a check on outgoing messages for this kind of thing. When an agent reminds you about something it asked earlier, the message is handed back unless it links to the ask and says again what it needs. Two gaps let the 29 November message through:

- The check skipped the first time an agent mentions something. But "it's waiting in your app" is usually the first time you hear about it.
- The check never looked at whether the linked item was still waiting on you. A link to a card that was already finished passed just as well as a link to one that needs you.

## What this adds

- Any message saying something waits for you in another place now needs the link to that exact item, even the first time. That can be the card, the original message, the decision document or the approval page. A link to the app's home, the whole board or a pull request doesn't count.
- When the link is a card, the check reads who that card is really waiting on: you, someone else, or nobody. If it is waiting on nobody (finished, archived, or back with the agent), the message is handed back, because saying it waits on you would be untrue.
- A question asked in full inside the message itself is still fine without a link, even if it also says the same request shows in your app.
- If a safety check is holding something the agent wants to do, the agent links that check's own approval. It must not make a separate card, because approving that card would release nothing. If the approval can't be linked, the agent says exactly where it is; if it never reached you, the agent says so plainly and reports the bug.
- A card that was removed, or that is only the agent's own internal note, never counts as waiting on you.
- An agent may still send the message with a written reason, but only for a few named cases, and every such override is counted, so a repeat of the 29 November message would show up.
- Only cards get the "is it still waiting" check for now. Approval pages and documents need their link, but whether they are still open gets checked in a later change that is already scheduled.

## What does not change

It is still a nudge: the agent either fixes the message or sends it with a written reason. It uses the same on/off switch as the existing check, and messages sent by automatic code are still handled separately. Nothing new is stored.

## What you will notice

Fewer "it's in your app" messages that leave you hunting. When an agent says something waits for you, the message has a link that opens that exact thing, and it really is waiting.
