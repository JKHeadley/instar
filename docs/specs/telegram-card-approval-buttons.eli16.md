# Approval cards reach Justin's Telegram chat, with a link that opens the card in the app (plain-language overview)

## What this change is

When the agent needs Justin to approve a piece of work, it writes a card on the Work Board. Today he only finds that card if he opens the app and looks. On 1 December he was sent to a card and couldn't see how to approve it. This change sends every card that needs his approval to his own private Telegram chat. The message gives a short summary and a button that opens that exact card in the Instar app, where he approves it with Face ID as he already does.

## What already exists

- Approving a card in the iPhone app with Face ID already works. On 3 December Justin started a new app version that way.
- A half-finished change from 24 November (pull request 3788) already teaches links to open a named card. It stalled on two failing checks. The Chief of Staff agreed today that this project takes it over and finishes it, keeping the original author's credit.
- The app team is adding the matching card screen to iPhone build 150, using the same link format.

## What is new

- One Telegram message per card that needs approval, sent to Justin's private chat. It goes out again only if the card's content changes, and never once the card is approved, archived or on hold.
- The message text is built by the server from the card itself, as plain text, so nothing written into a card can disguise the message.
- Two buttons: "Open this card", and "Open the app" as a fallback, because the app he has installed today can't open a single card yet.

## The safeguards, in plain terms

- Nothing in Telegram approves anything. The buttons are links only. Approval still happens in the app with Face ID.
- Telegram approve buttons come later, through a separate safer relay that Identity and Security asked for. Today the agent can read the relay key, so it could fake a tap.
- Only one machine, the one currently in charge, sends the message. An "already sent" note is shared between Justin's machines, so a machine move rarely sends it again; if a machine stops at exactly the wrong moment, Justin may get the same card twice, but never miss one.
- Cards the agent keeps for its own private work are never sent. A burst of edits makes one message, and at most six arrive per hour; anything beyond that is summed up in one line.

## What the reader needs to decide

Nothing. The Chief of Staff agreed the scope today. Identity and Security set the limit that Telegram carries no approval for now. Justin will see the first card arrive in his chat after the update, and the card button will open it once app build 150 is installed.
