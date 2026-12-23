# The first message of a restarted Codex conversation is sent

When Instar restarts a conversation, the conversation has forgotten what it was doing. So Instar types a first message that says where the saved context is. It does this like a person would: it pastes the text and then presses Enter.

Before pressing Enter it looks at the screen. If a question is showing there instead of the input box, Enter could choose an answer, and in the worst case close the program. So it presses Enter only when it can see its own message in the input box.

That look was too narrow. It read only the last eight lines of the screen. In Codex, Instar's restart message fills about 15 lines, and the check searched for its first line. The first line was always higher up, so the check never found it. Instar did not press Enter and wrote in its log that a menu had opened. There was no menu.

On 22 December 2026 this happened 17 times on one machine in under four hours. Conversations that already had a number still got later messages, but they missed the one that restores their context. New ones got no number at all and then refused every message.

Now Instar also looks at the last prompt line, however high that is, and presses Enter if its own message begins there. An empty prompt, a menu option or another text up there does not count. It still does not press Enter when a question is showing.

What this does not do: it does not send again the messages that were held before. One gap stays: a question without any of the usual signs, shown below a long message, would get the Enter. For short messages this was already so. To undo the change, revert it.
