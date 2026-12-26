# Local messages are filed with the sender's conversation

Agents on one computer can write to each other. Every message names the conversation it belongs to, a bit like a subject line.

The program does not simply believe this. It looks whether the conversation really belongs to the sender. If it does not, the message gets a conversation of its own. That is right and stays so.

But the order was wrong. The program first filed the message under the conversation it named, confirmed it there, and ended a waiting reply there. Only then did it decide where the message belongs. So a message could be handled in one conversation and be written down in another. The first conversation looked answered although nobody had answered in it.

Now the decision comes first. Filing, confirming, recording and delivering all use its result. The delivery checks once more who owns the conversation. When the sender and conversation ownership stay the same, a message that is sent again because the first try failed goes to the same new conversation and is written down once.

The record also says more clearly who wrote a message. If the signature verifies, the record holds the key that the signature proves. The name the sender states is kept beside it as a label for display.

Entries from before this change stay readable, so running conversations go on as before.

Who may answer whom does not change, and no check becomes weaker.

To undo the change, revert it.
