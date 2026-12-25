# A start opens the message store once

The sessions of an agent send each other messages, and the server keeps each one as a small file. When the server stops, a message may be left half done: on its way to another machine, about to be typed into a session, or refused without the sender having heard of it. So after each start the server looks for such messages and finishes them.

Three steps do this, one for each kind. Each step read every stored message from the first to the last. On one of our machines that is more than 150,000 messages. Then the regular check for undelivered messages started and opened all of them a fourth time.

It is like three people who each read a whole library to find a few marked books, while a fourth is already making a list of all books.

One such pass cost 17 seconds of computing and 440 MB of memory. On the day we measured, not one message was unfinished. And all of it happened in the first minutes after a start, when everybody wants something from the server at once.

Now the list carries the marks. The regular check notes for each message whether something is left to do. The three steps wait for this one list and read only the marked messages. If the list is being made just then, they share it. If making it fails, the next one who asks starts anew.

What happens with an unfinished message is the same as before. To undo the change, revert it.
