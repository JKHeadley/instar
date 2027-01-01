# The Letter at Closing Time

Imagine you hand a letter to a post office in the very minute it closes. The clerk has already taken off the badge, so the letter is not accepted. Nobody stamped it and nobody put it in a bag. But the note you get back says: "This letter may already be on its way. Please do not send it again." So you go home, and the letter never arrives.

That is what could happen to an answer from an agent. When an agent's server restarts, for a new version for example, there are a few seconds in which it still takes requests but can no longer send a message. An answer written in just those seconds was turned away, with the wrong note.

Now the note is right. If nothing at all was done with the answer, it says: "Nothing was sent, you can try again." The script that carries the answers already knows what to do with such a note. It puts the answer in its box, and after the restart the answer goes out once.

What if something had already been done with the answer, if perhaps a part of it was on its way? Then the old, careful note stays. Nobody should get the same answer twice.

Three limits stay as they are. An answer that has waited longer than thirty minutes is no longer sent. Buttons under an answer are not kept in the box, only its text. And this is about answers that an agent writes in a conversation, not about notices that the server sends by itself.

You do not have to set anything.
