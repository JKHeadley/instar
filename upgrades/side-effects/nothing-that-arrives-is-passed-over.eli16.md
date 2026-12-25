# Nothing that arrives is passed over

**Change class:** correction — corrects: observed: on 25 December 2026 the chat page reported a new message as read while the reader was about 1,000 pixels above it and the New messages button was showing; reproduced with made-up messages in Chrome, not reported by a person; GitHub run 51784508644 of 25 December 2026 stopped with "invalid complete JSONL record after persisted feedback cursor"; on 25 December 2026 the end-to-end test of a restarted lifeline needed a second try in a full check of main — surface: an open conversation on the Conversations page and src/feedback-factory/store/JsonlFeedbackStore.ts and tests/e2e/lifeline-keep-server-adoption.test.ts

These three small changes share no file and are tested together.

When you were reading older messages in a conversation, a new message below the screen was marked as read at once, and the unread count was gone on all your devices. It now stays unread until you reach it. The page also keeps showing the newest message when the line about the live session appears; before, it could slip out of sight although you had not moved.

The file of problem reports is made for more than one writing program. After writing its own line, the server moved its bookmark to the end of the file and could jump over a line that another program had just added. This stopped one automatic test. Now the server moves the bookmark only past its own line.

One of the tests asks whether the server has stopped. When the computer is busy, the program can honestly answer that it does not know. The test took only a clear "no" and failed. Now it asks again for up to twenty seconds. A server that really stopped still fails the test.

To undo all three, revert the change.

## A message that arrives out of sight is not marked as read

When you have a conversation open on the dashboard, the page tells the server which message you have read. The server then clears the unread count on all your devices.

The page did this for every new message in a focused window, wherever you were in the conversation. If you had moved up to read something older, a new message arrived below the screen, a button said "New messages", and in the same moment the page reported that very message as read. It is like a letter that is ticked off as read because it was dropped into the letterbox. Later no device told you that something was waiting.

Now the page holds that report as long as the button shows and the end is not on the screen. When you reach the end, by scrolling or with the button, the report is sent once.

There was a second cause. Shortly after a conversation opens, a line appears that says whether a session is running. It takes a little height from the messages, and the page did not move along. So you were a little above the end without having done anything, and the next message arrived out of sight. Now the page stays at the end if you were there. If you had moved up, or followed a link to one message, you keep your place.

Short conversations and conversations you simply open are read as before.

To undo the change, revert it.

## A report that another program writes at the same moment is no longer passed over

Reports about problems are kept in one long file. The file is made so that more than one program can add lines to it. The server remembers how far it has read, like a bookmark.

When the server adds a line of its own, it moves the bookmark forward, because it does not need to read its own line. Until now it moved the bookmark to the end of the file. But between writing the line and looking for the end, another program could add a line too. Then the bookmark jumped over that line, and the server never read that report until it loaded the whole file again. Nothing said so. If only half of that line was there at that moment, the next pass stopped with an error instead. That error was seen in an automatic test on 25 December 2026, in which two programs write at once. On a running agent only the server writes this file today, so nothing visible changes there.

Now the server learns exactly where its own line begins and ends, and moves the bookmark only past that line. The same gap existed when the whole file was loaded: the bookmark now stands where the reading really stopped.

Reports that are already stored are not changed, and the file looks the same as before.

## The adoption test asks again when the terminal program gave no answer

An agent has two programs: a server that does the work, and a small watcher that starts the server again if it stops. When only the watcher restarts, the server must keep running, and the new watcher must find it and take it over. A test checks exactly this.

In the middle of the test it asks: has the server stopped? The program looks at the list of running sessions to find out. It gives that look one second. If no list comes back in that second, it does not guess. It says "unknown". That is right, because a wrong guess could lead to a second server.

The test, however, accepted only a clear "no". On a busy computer the list can take longer than a second, and then the test failed although nothing was wrong. That happened on 25 December 2026 in a full check, and the test had to be run a second time.

Now the test asks again, for up to twenty seconds, until it gets a clear "no". If the server has really stopped, the answer stays "yes", and the test still fails. The program itself does not change.
