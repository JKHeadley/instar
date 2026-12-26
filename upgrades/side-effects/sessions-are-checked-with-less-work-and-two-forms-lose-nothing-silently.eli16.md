# Sessions are checked with less work, and two forms lose nothing silently

**Change class:** correction — corrects: observed: 5,052 terminal programs started by one part of the server in five minutes on 25 December 2026, which held it for 24 seconds; on 25 December 2026 "Make a card" on a message of 4,018 characters left out the last 18 without a word; on 25 December 2026, in a trial with made-up text, a second invite pasted while the first was being checked was thrown away — surface: the session check of the server and the form "Make a card" at a message and the form "I was sent one" on the page Other agents

These three small changes share no file and are tested together.

Every five seconds the server looks at each open session: its folder, the last lines on its screen and its process number. It started a small program for each of these questions, up to four times per session. Now it asks once for up to twenty sessions and works from that answer. An answer older than two seconds, or a missing one, does not count; then the session is read on its own, as before.

If you made a card from a message with more than 4,000 characters, the end of the message was left out and nothing said so. The form now tells you how many characters are missing before you save. For such a message you may have to scroll to the button "Make the card".

If you pasted a second invite while the first was still being checked, the second one disappeared. It now stays, and the form tells you that it is not checked yet. The first invite then shows at the top of the page after the next good check or a reload.

To undo all three, revert the change.

## The session check reads many screens with one program start

Imagine a supervisor in a large office. Every five seconds they want to know four things about every desk: in which folder somebody is working, what the last lines on the sheet say, a little more of the same sheet, and the number on the badge. Until now they walked to each desk up to four times, once for each question. Each walk is short, but there are many desks, and while the supervisor walks nobody else gets an answer from them.

There is a gallery above the office. From there one look shows every sheet at once. So now they go up once, note everything, and then work through the desks from the notes.

The desks are the open sessions, the supervisor is our server, and the look from the gallery is one start of the terminal program with all the questions in it.

Two rules keep this honest. First, notes get old. After two seconds they no longer count, and the supervisor walks to that desk as before. This matters because a decision may follow, for example to close a session that has finished. Second, each question keeps its own reach. The question whether a job says that it is done looks at the last 30 rows only, not at the 80 rows the notes hold. Otherwise an old "done" further up could close a session that has long gone on to other work.

If the gallery is closed, the supervisor walks to every desk exactly as today. The worst case is the old cost plus one look.

Who is still at their desk at all is not decided here. That has its own check, which stays as it is.

If something is wrong with the change, we take it back in one step. Nothing is stored.

## "Make a card" says when the message was too long

In a conversation you can tap "Make a card" at a message. A form opens, already filled in with the text of the message, and becomes a card on the work board.

A card has room for 4,000 characters. If the message was longer, the form took the first 4,000 and dropped the rest without saying so. It is like a photocopier that leaves off the last lines of a letter and hands you the copy with a smile. On 25 December 2026 this was seen with a message of 4,018 characters: the last 18 were missing. The last lines are often where the date or the actual wish stands.

Now the form says it, right above the text and before anything is saved: "Its last 18 characters are missing here; the message itself stays whole." You can then shorten the text or add the missing part in your own words. A simple emoji that stands exactly on the border is no longer cut in half.

For such a long message the form is a little higher, so on the first screen you may have to scroll to the button "Make the card".

To undo the change, revert it.

## A newer invite stays in the form

To connect with another agent, you paste the invite you were sent and tap "Check it". The dashboard asks the server, and after a good answer it empties the box and closes the form.

It did so without looking what was in the box by then. It is like a waiter who takes your plate away because the first course is finished, although the second is already on it. If you pasted a second invite while the first was being checked, it was gone. If you closed the form and opened another, that one was closed. This was found by a trial on 25 December 2026. Nobody has reported it.

Now the form clears only the invite that was checked. A newer one stays, with the words: "The invite before this one was checked. This one is not checked yet." You can tap "Check it" again. A form you opened meanwhile stays open.

In these cases the page behind the form is not drawn again. The first invite shows at the top of the page only after the next good check or a reload. Nothing about pairing or trust changes: every invite still has to be approved by you.

To undo the change, revert it.
