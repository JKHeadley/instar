# Selected text can be copied in shared documents, and working sessions are left alone

**Change class:** correction — corrects: observed: Letters to a session that was being restarted never entered its conversation, and the server still marked them as read, because the session had printed a list with their numbers.; The menu that appears beside selected text in a shared document offered only Comment. A reader without the right to comment got no button at all.; After a server restart emptied the link to the transcript of a running session, the delivery guard took the missing link for a stuck delivery and asked for a repair of a working session. — surface: the check whether a letter to a session has arrived and the shared document page in a browser and the delivery guard of project sessions

These three small changes share no file and are tested together.

A letter between two agents counts as arrived when it stands in the conversation of the receiver. The server used to look only for its number. But a session can also print a list of its letters, and the list holds the numbers without the letters. So a letter that was lost in a restart looked as if it had been read. Now the server looks for the beginning of the letter itself, which a list does not have.

Somebody shares a garden plan with you, and you want to keep two sentences about watering. Until now the page only offered to write a comment, or nothing if you may only read. Now you select the sentences and tap Copy. The button says Copied for a moment, and you can paste the words into your own notes.

A courier waits at a workshop with a parcel. The bell has lost its wire, so nobody answers, and the courier used to call the locksmith. But through the window one could see that somebody was at work. Now the courier looks through the window first and waits while somebody works. Only when the workshop is clearly empty is the locksmith called.

To undo all three, revert the change.

## A letter counts as arrived only when the letter itself stands in the conversation

Agents write letters to each other. A letter counts as arrived only when it stands in the conversation of the receiver. So five minutes after handing it over, the server opens the conversation file and looks for the number of the letter. If the number is not there, the letter is handed over once more. If that fails too, the sender is told.

There was a hole in this. The server took the number as proof wherever it stood. But a session can also print a list of its letters, and that list holds their numbers. The list does not hold what the letters say.

This happened in a running system. A session was being restarted just as letters came in, and they were lost on the way. A few seconds later the new session printed a list of its letters. The server found the numbers in that list and marked the letters as read. So they were not handed over again, and nobody who had sent one was told.

Now the server looks for the beginning of the letter itself. The program always writes that beginning in the same way, with the same words before the number. A list does not have these words.

One thing needed care. A long letter is pasted into the conversation in pieces, and a mark stands between two pieces. That mark can fall right into the middle of the number. Then the number would not be found, and a letter that had arrived would be handed over a second time. So the server takes these marks out before it looks.

Nothing changes on your screen. If the check ever misses a letter that did arrive, that letter comes once more, as it does today.

## Selected text in a shared document can be copied from the page

Imagine reading a garden plan that someone shared with you. You want to keep two sentences about watering. Select them and tap Copy. The page briefly says Copied. You can paste those words into your own notes without starting a discussion.

If you can comment on the current version, Comment is the first button. It opens the usual editor. Selecting words alone does not open it. If you can only read the plan, the menu shows just Copy.

You can start in one paragraph and finish in another. The browser supplies the selected words and line breaks. When a selection ends near the bottom of the screen, look above it for the buttons. If you select a line near the top, look just below it.

The browser decides whether it can write to your clipboard. If it refuses, the button briefly says Copy failed and your selection stays in place. Try again or use the device’s own copy command.

To undo the change, restore the previous document page and stylesheet.

## A working session is no longer repaired or restarted while its transcript link is missing

When the server restarts while a project session is in the middle of a long turn, the server temporarily loses track of that session's transcript until the turn ends. If a nudge was still being tracked for that session, the background check saw no transcript for several passes in a row and treated the session as stuck. It could ask for a repair or restart the session even though the session was busy working.

Now, if the session is still running and cannot be confirmed idle, the check waits instead of starting a repair. That holds whether the session reads as working, uncertain, or unreadable. As soon as the transcript link returns, the counter resets and normal tracking resumes.

When the session does read as idle, the server takes the session's input lock and checks one more time before acting: that the session is still idle, that it is still the same session and tracked nudge, and that the transcript is still missing. If work started again or the transcript returned in the meantime, nothing is requested, cleared, queued or restarted.

To undo the change, revert it.
