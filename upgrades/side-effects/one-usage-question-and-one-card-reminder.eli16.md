# One database question for each usage scan, and one reminder for a forgotten card

**Change class:** correction — corrects: observed: the server asked its database for the last position of each conversation file separately, even when none of the files had grown; and on 28 December 2026, in a read of the rules for held cards, a running session that has forgotten a card keeps it without an end, and the board goes on saying that the agent works on it — surface: the background scan that keeps usage totals current, and the work board, where a session holds the card of a request it recorded

These two small changes share no file and are tested together.

The server asked its database for the last position of each conversation file separately, even when none of the files had grown. Now it reads the saved positions once for all folders. Usage totals are calculated the same way, and you do not need to change any settings.

When you ask your agent for something, the session that hears it keeps the request on a card. If that session forgets the card, your request could wait without an end. Now the session is reminded once. If it still says nothing, it is told that another session takes over, and then the work goes on there. You are not bothered with any of this.

To undo both, revert the change.

## Read saved file positions once per usage scan

The server asked its database for the last position of each conversation file separately, even when none of the files had grown. Usage totals are calculated the same way. You do not need to change any settings.

The background usage scan now reads the saved positions once for all folders. It still checks each file against the same rules. A new file, a replacement or a change in size still prompts a read. The reader checks the latest saved position when it opens the file. The separate synchronous scan is unchanged.

If a file grows after its size was checked, the next scan picks up the extra lines. A second reader can make a file look worth opening again, but the position used to count its contents is still current.

Reading the list takes one uninterrupted turn and uses memory in proportion to the number of saved positions. A very large list can briefly delay other requests.

To undo the change, revert it.

## A session that holds a card and says nothing gets one reminder

Imagine a kitchen with two cooks. The first cook takes a slip with an order and puts it in a pocket. As long as that cook is in the kitchen, nobody else begins the dish.

But cooks forget things too. The slip stays in the pocket, the cook makes other dishes, and the guest waits. On the board it says: being cooked.

Now the head waiter goes to the cook after a while and says quietly: you still have the slip of table five. That is said once. The cook can answer: it is in the oven. Then everything is fine and the time starts again.

If the cook says nothing, the head waiter comes back later and says: I am taking the slip now. Only when the cook has heard it does the second cook get the slip. So there are never two plates for one guest. And if the first cook has gone home in the meantime, the second cook gets the slip at once, as before.

The guest hears nothing of all this. The guest only gets the dish.

To undo the change, revert it.
