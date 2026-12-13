# Mark a message's unverified sender name: the plain version

**What this is.** Your agent runs several working sessions, and they send each other messages. Each message carries the name of the session that sent it, so the answer can find its way back. The session writes that name itself, and the server has no separate proof of who is calling.

**What went wrong.** On 11 December one session was running on a Codex subscription. In one reply it wrote the subscription's account name, "codex-amrch", where its own session name belonged. That name was in front of it because it appears in the folder paths the session reads. The server stored the reply with that wrong name, and the receiving session had no way to tell. An answer sent back to "codex-amrch" had nowhere to go.

**What already exists.** The server already checks the name after saving the message, and it warns the sender, telling it to use its own session name. That warning reaches only the sender, not the receiver. The server also already records which session each message was actually delivered to.

**What is new.** When the sender's name is no running session here, the message is stored with that name exactly as written, plus a marker. The receiving session sees a plain line in the message header: "sender unverified: no running session is named codex-amrch". When the message is a reply going back to whoever sent the message it answers, the line adds "it replies to a message delivered to echo-increasing-throughput". That is a hint the receiver can weigh; it never replaces the name.

**Why not just fix the name.** An earlier version replaced the name with the hinted session. The Chief pointed out that a message id is not a secret, so anyone could make a wrong name look right that way. Marking the doubt is safe; guessing a replacement is not.

**The safeguards.** Nothing is ever refused, delayed or renamed. On any error the message goes out exactly as today, with no marker. Only the server sets the marker; a marker a caller writes itself is dropped. The name decides no permissions anywhere.

**What to decide.** Nothing for a person. It is one small change, to be re-checked by a non-author after the Chief's concern, and it can be undone with one revert.
