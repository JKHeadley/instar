# A chat is saved in the browser also when a message overtakes its first read

The dashboard keeps a copy of the chats you have read, in your own browser. If the connection is gone, you can still read them there.

The copy is written at two moments: when the page has read a chat for the first time, and later whenever a new message arrives.

There was a small gap between the two. Imagine a new message arrives in exactly the moment in which the page reads the chat for the first time. The first read then said: something has changed meanwhile, my copy may be too old, I leave it. And the new message said: the chat is not ready yet, I leave it too. Both left it to the other, and nobody wrote the copy.

On the screen everything was right: you saw all messages. But the chat was missing from the saved ones, until the next message came or you opened the chat again.

We noticed it because a test was red on 27 December 2026. The test opens a chat and then looks whether its copy is there. We ran it 80 times in a row on each of three machines. Five times the copy was missing, always in the same way.

Now the first read writes the copy itself in this case, with the new message in it, just as the page shows it.

A new test lets the message arrive during the first read on purpose. Without the repair it fails, with it both messages are in the copy, in the right order. And the older test now says which step it was waiting for when it fails, so the next cause is found faster.
