# Notes between an agent's own sessions are no longer blocked for naming a design document

Before an agent sends a message, a quick check reads it for common mistakes. One rule stops the agent from handing a design document to its person for review without a link the person can open on their phone.

That rule only looked at words: a design-document path, plus a word like "review". It did not look at who the message was going to. So when one of the agent's sessions passed a note to another session, and the note mentioned a design document, the note was blocked as if it were going to the person. This happened four times on 8 December and cost each session a rewrite.

Now the rule lets a note through only when it is sent in one exact, locked-down form that the check can prove stays on this machine and goes only to another of the agent's sessions. The form names the real curl program by its full path, tells it to ignore settings files and proxies, sends to the machine's own address only, and addresses the note to this machine. Any other way of sending is checked exactly as before, including anything that goes to the person. A new note in every agent's instructions teaches the exact form, so sessions can actually use it.
