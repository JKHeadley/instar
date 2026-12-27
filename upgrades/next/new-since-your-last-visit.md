# A conversation says how much is new since your last visit

## What Changed

An opened conversation shows how many messages are new since your last visit, with a button that jumps to the first of them.

## What to Tell Your User

You can see where you left off. If only a smallest number is known, the page says "At least". Opening a conversation does not answer a question in it.

## Summary of New Capabilities

- "N new since your last visit" with "Jump to first new message" in an opened conversation on the Chats page.

## Evidence

Nothing was counted. That the number goes away on opening was read in the code of the page. The cases use invented messages. The number stays while the conversation is open, says "At least" when only a smallest number is known, and says "New messages" when the number is not known. The jump finds the first new message, also in a conversation of another machine. If the first request for the messages fails, or a regular refresh overtakes it, the button works as soon as the messages are there. A fifth case is a guard and passes without the change as well: a conversation already marked as read gets no such line afterwards. The pictures come from the real page in a real browser.
