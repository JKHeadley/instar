# Reading the Work Board no longer holds the server for seconds

Your agent has a board with cards, one for each thing to do. When a card is no longer needed, the agent takes it down and puts it into a drawer. The board also shows how many cards went into the drawer on each of the last days.

To count them, the agent took every card out of the drawer and asked: from which day is this one? That is a quick question. But the helper who answered it was too eager. For each card he also worked out when that day ends. He did so by moving the clock forward a quarter of an hour at a time and looking at a new calendar at every step, until the date changed. Then he gave both answers, and the second one was thrown away.

With ten cards nobody noticed. With several hundred cards in the drawer it took more than two seconds, every time somebody looked at the board. In that time the agent could do nothing else, not even answer you.

Now the helper says the day at once, and he works out the end of the day only if somebody asks for it. That happens in one place only: when the agent opens a new card, because there is a limit for each day, and the agent wants to know when the next day starts.

To undo the change, revert it.
