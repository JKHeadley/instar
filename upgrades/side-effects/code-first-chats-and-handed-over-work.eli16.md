# Sooner to the code to scan, chats that do not wait, and a record of handed-over work

**Change class:** capability — ladder: not applicable: it reads records that the agent already keeps, shortens two waits and switches nothing on

These three small changes share no file and are tested together.

On a computer that is not linked the code to scan comes before the rest of the dashboard.

The Work board shows how handed-over work was delivered against its first date.

If one of your computers was slow, opening a chat took two seconds each time. Now the chat opens after half a second at most when its messages were read before. A message that lies only on the slow computer can appear a moment later.

To undo all three, revert the change.

## The code to scan comes before the whole dashboard is loaded

Imagine a big library. At the door stands a machine that prints a visitor card.

Until now, a new visitor had to wait outside until all the shelves had been rolled into the hall. Only then somebody looked up, saw that the visitor had no card, and pointed to the machine at the door. The shelves were no use for that at all.

Now somebody looks first. Has the visitor a card? Then the hall opens as always, and nobody asks anything more. Has the visitor no card? Then they go straight to the machine, and the shelves stay where they are.

And if it is not quite clear, for example because the visitor has a letter of invitation in the hand, or came from the machine a moment ago, then the hall opens as before and everything is looked at properly there.

The one at the door never thinks for longer than three seconds. After that the hall opens in any case.

To undo the change, revert it.

## The Work board shows how handed-over work was delivered against its first date

Your agent can hand work from one conversation to another and name a date for it. That is an order. If the work is not there by the date, the order comes back.

So far nobody could see how such dates usually turn out. When the next one was named, it was a guess again.

Now the Work board has one more line, called “Handed-over work”. You find it when you choose the internal cards of the agent. It is closed, and it reads nothing until you open it. Then it says, for example: 1 of 4 orders originally due in the last seven days had a recorded delivery. Under it stands what the records do not prove: who delivered, and whether work without a recorded delivery was done anyway.

After that come the times: how early or late the middle delivery was against the first date, and how long it took from the order to the delivery. The first date counts even if it was moved later. Otherwise every moved order would look punctual.

What the numbers are not: they show how quickly an order was answered. An answer can still leave work to do. So they are no promise of how long building something takes. The note for the agent says that these are elapsed times, waiting included.

To undo the change, revert it.

## Opening a chat no longer waits two seconds for a machine that answers late

Your agent can live on several computers. When you open a Telegram chat, the computer you ask calls all the others and puts their messages together. If one of them is slow, it used to wait two full seconds, every time, even though it still knew what that computer had said a moment ago.

There was a second reason. The slow answer did arrive, only too late for the page. It was then counted as if it had come in time, so the next time the computer was trusted again and the page waited again.

Now a chat waits half a second at most when it knows the last messages of that computer. An answer that comes too late is still used, for the next time you look. But it no longer counts as in time. As soon as the computer answers quickly once, it is waited for again.

The price is small: a message that lies only on a slow computer can appear one moment later than before.

To undo the change, revert it.
