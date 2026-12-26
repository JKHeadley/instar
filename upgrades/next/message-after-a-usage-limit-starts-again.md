# A message after a usage limit starts the conversation again

## What Changed

If a conversation ended because its subscription account was used up, your next message starts it again on another connected account. If every account is full, you are told so, with the time of the next reset when it is known. If there is only one login or nothing is known, you are told once that the limit may still hold, and your next message starts it anyway.

## What to Tell Your User

Nothing. If the answer says that every account has reached its limit, please send the message again after the time it names, because nothing answers it by itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The old notice was counted in the message history of one agent, by its fixed first words and without reading other texts: none since May 2026, while other notices of the server are there. The new cases run the shipped message handler with invented sessions. An ended session starts again with the message and names the ended account to the start; with no account on record it starts as usual; two quick messages start one session, and the second is told that it was not delivered; with every account full nothing starts and the text names the reset, or says that it is not known; with one login and no reading, and when the accounts cannot be read, the first message is answered with one honest line and the next one starts the conversation; if that one ends at the limit too, the line comes again first; when the server gives an unanswered message in again by itself, that starts nothing once the person was told, and tells them once if nobody had; after a full answer the next message starts at once when room is back; with starts pinned to the connected accounts, all of them full counts as full even when the login of the machine is unknown; and a session that ended for another reason behaves as before. Further cases show that both choosers prefer another account and fall back to the ended one, and that a Claude and a Codex conversation keep their history on the new account.
