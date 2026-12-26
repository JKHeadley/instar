# The agent address opens the dashboard, sent files stand in the history, and an account move waits for a typed message

**Change class:** correction — corrects: observed: the agent address returned an error and Messages to you opened with the number of delayed messages; on 26 December 2026 a project that had just sent a picture into its conversation was still shown as quiet since the day before, because a sent file left no row in the message record; on 26 December 2026 a message between two agents was marked delivered, stood unsent in the input box, and was lost when an account move closed the window 22 seconds later — surface: dashboard entry and message records and the message record of a Telegram conversation, and the last message read from it and messages that arrive just before a session is moved to another account

These three small changes share no file and are tested together.

If you typed just the address of your agent in a browser, you could get an error, although the dashboard worked. Now that visit goes to the dashboard, with the usual sign-in. On the page called Messages to you a delayed reply used to take over the title, and the link to see who wrote each message sat at the end. Now the title stays, and the link to the message log comes first.

What an agent writes to you is also kept in a history. A picture was sent but not noted there, so the project looked silent. Now a sent picture or file gets its line too, with its kind and its caption. The file itself is not kept in the history.

When the account of a session is nearly used up, the session moves to another one and its old window is closed. A message had just been typed into such a window and was not submitted yet, and it was lost. Now a move waits up to a minute after a text was typed, so that it can go in first. This works where the check before a move is switched on.

To undo all three, revert the change.

## The agent address opens the dashboard, and Messages to you puts the message log first

If you typed just the address of your agent in a browser, you could get an error even when the dashboard worked. You had to know to add the word “dashboard” to the address. Now the agent sends that visit to the dashboard for you. If you have a bookmark that takes you straight to a file or another dashboard page, it still opens the same way. Opening the agent address gives you the usual sign-in screen if you need it. It does not sign you in.

On the page called Messages to you, a delayed reply used to take over the title. A link to see who wrote each message sat at the end of the page. Now the title stays the same, and the link to the message log comes before the delivery details. You can still see what is delayed and ask the agent about it. If the records are locked, you still have to unlock them to see private details. Nothing in this change sends a message, retries a delivery, or changes which records you can read.

## A file your agent sent stands in the message record

Your agent can send you messages. Each message is also written down in a book, so that everybody can look up later what was said and when.

With pictures this was forgotten. The agent sent you a picture, you saw it, but nothing was written in the book. So somebody who looked into the book thought: this project has said nothing since yesterday. That was wrong.

Now a picture gets its line too. The line says what kind of thing was sent, and the words that went with it. If two things are sent together, they get one line together. The picture itself is not kept in the book.

There are times when no line is written. If the picture could not be sent, there is nothing to write down. And if you send a photo yourself, your own message already has its line, so the copy does not get a second one.

One thing stays as it is: if a separate small program sends the picture, the main program reads the new line only after it has been started again.

To undo the change, revert it.

## An account move waits while a message may still stand unsent

A conversation with an agent runs in a session, and the session uses a subscription account. When that account is nearly used up, the session is moved to another one. The old window is closed, and a new one opens and goes on with the same conversation.

Before the window is closed, a check looks whether the session is busy. If it is, the move waits or is tried again later.

On 26 December a message went missing between two of our agents. It was typed into the window while the session was finishing its last command. The text stood in the input box and had not been submitted yet. The session had nothing else to do, so the check called it idle. 22 seconds after the text was typed, the move closed the window, and the message was gone. Its record still said that it had been delivered.

There is a watch that finds such stuck text and presses Enter for it. It needs about 20 seconds without activity before it acts, and the move was faster.

Now an account move also asks whether a text was typed into the session within the last minute. If so, the session counts as busy. A move by hand gets the answer it already gets for a busy session and can be tried again. A move away from a full account waits inside the time limit it already has, and then goes.

Restarts that a person asks for are not held back, and neither is the repair of a session that hangs.

In the 20 hours before, 14 sessions were moved or restarted. Nine messages arrived shortly before one of these, and one of them was lost.

Some limits stay. The check before a move is switched on only in some installations; where it is off, a move still closes the window at once. A text that stands unsent for more than a minute is not protected, and neither is one that a person types directly into the window. There is no new setting. To undo the change, revert it.
