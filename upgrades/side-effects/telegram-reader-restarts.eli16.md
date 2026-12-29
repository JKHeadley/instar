# A yes during a restart counts, and the Telegram reader takes up an update itself

**Change class:** correction — corrects: observed: on 28 December 2026, on a test agent, a yes given while the server started anew changed nothing and got no answer, and a topic made in that time started without the saved model; and on 28 December 2026 the Telegram reader on three of four machines still ran the version from hours before, with an installation in between, so repairs of the reader did nothing — surface: the part that reads the Telegram messages, while the server is away, and the part that reads the Telegram messages, after an update

These two small changes are tested together.

Your agent restarts now and then, mostly for updates, and is away for a short moment. Until now, a yes that you gave as a reply in just that moment arrived without the question it belonged to, so nothing happened. A new Telegram topic made in that moment started without the model you had saved for new topics. Now both are kept and handed over in the right order as soon as your agent is back.

Your agent has a small part of its own that reads your Telegram messages. Until now, on most computers, it kept running the old version for hours after an update. Now it follows by itself in a quiet moment, some minutes after the update. No message gets lost or is read twice, and your agent keeps working meanwhile.

To undo both, revert the change.

## A yes and a new topic given during a restart are not lost

Imagine a doorkeeper who takes letters while the office is closed for a moment.

Somebody comes by and says: “My answer to your question about the garden is yes!” The doorkeeper writes on a slip: “Yes.” When the office opens again, a slip lies on the table. It says yes. But yes to what? Nobody knows, so nothing happens.

Now the doorkeeper writes: “Yes, to question number seven.” The office looks up question seven, does what was agreed, and says so. If a second slip says the same, the office answers: “That was already done.”

The second thing: a new room is opened while the office is closed. Until now the doorkeeper forgot to pass that on, and so the room was not set up the way the owner likes it. Now this goes on a slip too, and it is handed over before the first letter for that room.

If the office has an old way of working and does not know such slips, nothing breaks. And after a whole day the slip about a room is thrown away, because the room has long been in use by then.

To undo the change, revert it.

## The Telegram reader takes up an update by itself

In a house there are two helpers. One sits in the office, the other stands at the door and takes the letters.

Every few hours a new rule book arrives. The helper in the office puts down the old book, takes the new one and goes on. But nobody told the helper at the door. So the helper at the door worked with yesterday’s book, and when a mistake in it had been repaired, the mistake still happened at the door.

Now the helper at the door looks at the shelf from time to time: “Is there a newer book than mine?” If so, the helper waits for a calm moment. No letter in the hand, nobody at the door, the office open and quiet for five minutes. Then the helper steps outside for a few seconds and comes back with the new book.

If a letter arrives in just these seconds, it waits in the letter box. The helper takes it out afterwards, once.

The helper does not ring the bell to say “I have a new book.” It is written in the diary, and that is enough.

To undo the change, revert it.
