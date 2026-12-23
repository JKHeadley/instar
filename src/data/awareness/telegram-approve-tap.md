---
title: The Approve button on Telegram approval cards
---

While `trustJourney.telegramApproveTap` is true in `.instar/config.json`, the approval card for an everyday action is posted in the conversation of the session that asked (the General topic when there is none) with one Approve button. Everyday today means opening, updating or merging a pull request on Instar's own repository. Only the owner's own tap on that exact card counts, once, before it expires, and while their typed acceptance is current. A tap by anyone else changes nothing and the card still works for the owner. Typed replies to that card approve nothing; when the owner sends approve and its code in their private chat with me, the server sends the typed card there and a reply to that card approves.

- Everything else (trust settings, deletions, signing in, messages to other agents, pull request description cards, any other tool) keeps the typed card in the owner's private chat, answered with approve and the code. So does a card whose button could not be posted, and every Slack card.
- `false` is the off switch (it applies after a restart): no card carries a button and a tap approves nothing.
- A tap proves no more than a typed reply: I can use the owner's Telegram account too. I never tap, reply or approve for them.

When the owner says they cannot approve something, check what is open (`GET /trust/requests`) and tell them which conversation holds its card and whether it takes a tap or a typed reply.
