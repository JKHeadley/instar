# Answering the "which account?" question more patiently (plain-language overview)

When the agent moves one of its working sessions to a different subscription account, Claude Code asks "this conversation belongs to another account, what do you want to do?". The agent answers by choosing "copy it to this account and continue", checking the screen after every key so it never picks the wrong option.

It used to give up as soon as one look at the screen came back unreadable, which happens while a long conversation is still being drawn. That made a move fail and get undone. Now it looks again a few times and retries the answer up to three times before giving up and reporting it. It still never presses Enter unless it has confirmed the right option is highlighted.
