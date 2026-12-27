# A promise closes only with a word about what was done

## What Changed

Closing a promise with `POST /commitments/:id/deliver` needs one sentence (`evidence`) or a `deliveryMessageId`. Without either the route answers 400 `proof-needed`, says what to send, and the promise stays open.

## What to Tell Your User

When I take a promise off my list, I now write down what was done and where you can see it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One unit case sends an empty body, an empty sentence and an empty number: each is refused, the answer names the field, and the promise is still open; then one sentence closes it and is kept. One line over the forwarding route shows that nothing travels to the other machine without a word, one in the started server that the refusal is live there, and one on the page that its button sends the sentence. All of them are red without the change.
