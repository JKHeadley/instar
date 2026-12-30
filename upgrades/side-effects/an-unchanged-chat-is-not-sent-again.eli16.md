# An unchanged chat is not sent again

The app asks every few seconds whether something is new in a chat. To save data it can say which answer it already has. If nothing changed, the agent replies with an empty message, and the app keeps what it shows.

That did not work while one of the agent's computers was silent. Its messages are then shown from the last time it answered, and the answer says when that was. This time moved, although the messages were the same. So the agent took it for a new answer and sent the whole chat again, and again a few seconds later.

Now those times are left out when the agent decides whether something is new. A new message still arrives at once. So does the news that a computer has dropped out or come back, and that its messages are there for the first time.

What the app shows stays the same. The only difference in it: the time of the silent computer may look older than it is until something new arrives. It never looks fresher than it is.

Each person still gets only what they may see, and the comparison is made from their own answer.