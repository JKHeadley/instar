# A delivered promise asks whether the whole request is done

## What Changed

When a promise is delivered and its card stays open, the answer names the card, the request and the open items, and asks whether everything is done. The session can then send the proof for an item, also with a message number alone. A repeated call writes nothing twice. The question comes only when no other promise on the card is open. A promise that is too old to be opened again says what to do instead.

## What to Tell Your User

When your agent has kept a promise, it is asked at once whether your whole request is done. A finished request leaves the open list sooner, and a part that is still owed is taken up again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The listed cases show this before the merge. In addition, the session that ordered it looks after the installation at the next real delivery with a card: what its answer asked and what became of the card, and whether a card older than a day is still open although all its promises are delivered. Five cases fail without the change: the answer of a running server names the card, the request and the open item and closes nothing; the proof can be added after the delivery, once, however often it is sent; a delivery that comes from another machine keeps its item, and a message number is proof enough; with two promises on a card the question comes only after the second one has ended; and a promise that is too old to be opened again explains what to do.
