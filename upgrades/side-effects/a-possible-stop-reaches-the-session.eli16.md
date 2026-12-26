# A message that may be a stop is not left waiting when nobody could judge it

You can stop your agent in your own words. A small model reads such a message and says whether it is an order to stop. If that model cannot be reached, a second one is asked.

Sometimes neither answers. Until now your message was then treated like any other: it was put behind the work the agent was doing. If you had meant stop, the agent went on for minutes before it read it.

Now the program does two things in that case. It interrupts the step the agent is working on, once, and it writes one line before your message: this may be a stop, read it first; if it is one, stop; if it is not, answer it and go on with your work.

The program ends nothing by guess. Your agent reads the message itself and decides. If you had only asked a question, it answers and continues. If the agent is not working at that moment, there is nothing to interrupt and it simply gets the message with the line.

To undo the change, revert it.
