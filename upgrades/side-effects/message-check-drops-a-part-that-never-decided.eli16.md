# The message check no longer carries a part that could not decide anything

Before an agent sends a message, a second reader looks at it. This reader is a language model with a list of rules. It stops messages that hand the owner work the agent could do, that show commands nobody asked for, or that contain a secret.

One of the rules was about permissions. Suppose the owner says yes to something in the morning, and in the afternoon the agent asks for the same yes again. The rule should have noticed that. For this the program had to look through the conversation, find the yes and hand it to the reader.

That last step was never switched on. The program looked for the yes, wrote a note in a file at times, and gave the reader nothing. So the reader got a long rule about something it never saw. It read the rule again with each message and could never use it. When the rule was switched on for a trial, it noticed one of twelve cases.

Now the rule is gone, together with the search, the note and the setting. About a thousand lines of program and tests go with it. The reader has less to read and still does everything else as before.

One sentence was worth keeping. It tells the reader that asking for an approval is not a mistake. Without it, an honest question to the owner might have been stopped.

We do not claim that the reader judges better now. We compared the old and the new list on 22 texts and found no text with a different verdict in both runs. That is all we know, and it is enough for taking out something that did nothing.

To undo the change, revert it.
