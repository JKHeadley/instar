# A message to a one-shot run is refused at once

An agent has several sessions that work side by side and write messages to each other. The server delivers a message by typing it into the window of the other session, just as a person would.

There are two kinds of runs. An ordinary session waits at its window and reads what is typed. A one-shot run gets one task at the start, works through it and ends. It never looks at its window again.

The server did not tell the two apart. It typed the message into the window of a one-shot run and wrote down: delivered. After five minutes it saw that nobody had read it and typed it again. After ten minutes it told the sender that the message had not been read.

It is like pushing a letter through the door of an empty house, noting that it was handed over, and pushing a copy through the same door five minutes later.

For ten minutes the sender believed that all was well. Two project sessions had been started as one-shot runs by mistake, and for a while nobody could tell why messages to them seemed to vanish.

Now the server looks first at how the run was started. If it is a one-shot run, nothing is typed, and the sender hears at once: this run does not read messages. The message is kept in the inbox. A run that looks there can still fetch it, and the two sessions of that evening did exactly this.

Ordinary sessions get their messages as before. To undo the change, revert it.
