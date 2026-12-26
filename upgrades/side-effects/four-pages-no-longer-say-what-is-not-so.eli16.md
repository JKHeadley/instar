# Tour pages no longer say what is not so

**Change class:** correction — corrects: observed: on 25 December 2026, in a trial with made-up notices, a tap on the tile for unread notices opened "Nothing here right now." above the unread notice; the page said "Nothing is waiting on you." right above "+1 older, still waiting on you"; after the last of "Your jobs" was gone, that filter stayed on without a button and the list said "No job matches."; on 25 December 2026, in trials with made-up sessions, the line still said "Sending…" after the message was confirmed, and lost the reason of an unsent message when the connection came back — surface: the two tiles at the top of the page "Notifications" and the section "Needs you" of the page "Plans" and the section "Everything else" of the page "Schedule" and the line above the text box on the Sessions page

These four small changes share no file and are tested together.

On the Notifications page, a tap on the tile for unread notices opened the words "Nothing here right now." although the notice stood right under them. Both tiles now open one line that says what is there. If a machine did not answer, the line says so.

If a plan had been waiting on you for more than two weeks, the page Plans said "Nothing is waiting on you." and one line later "+1 older, still waiting on you". Now it says "0 need you, 1 older" and "Nothing newer is waiting on you." Tap the line about the older plan and you see it, also when you had chosen a filter.

On the page Schedule you can show only your own jobs. When the last of them was gone, the button "Your jobs" disappeared but the filter stayed on, so the list said "No job matches." although other jobs were there. Now the filter goes together with its button. Your search text and the order stay.

On the Sessions page the line above the text box said "Sending…" although your message had arrived, and it lost the reason when a message could not go out. Now "Sending…" goes away when the message is confirmed, and "Not sent" with its reason stays until you try again.

To undo all four, revert the change.

## A tile in Notifications says what it leads to

The Notifications page has two tiles at the top. One counts the unread notices, the other leads to the choices for what is sent to your phone.

A tap opens a small part under the tile and moves the page to the right place. That small part said "Nothing here right now." It is like a signpost to the station that says "there is no station here", while the train stands behind it. The notice or the choices were right under it. This was found in Chrome on 25 December 2026. Nobody has reported it.

Now each tile opens one line that is true. The first says how many notices are unread. The second leads to the switches. If a machine did not answer, the line says that too, because its notices are then missing from the number.

The line does not repeat the list or the switches, and nothing is asked a second time. "Back" and a second tap close it as before.

To undo the change, revert it.

## Plans says that an older plan is still waiting

The dashboard has a page with all the plans the agent is working on. Some plans can go on only when you answer something. New ones stand at the top. A plan nobody has touched for two weeks moves to a list of older plans, so that the top stays short.

But the top then said "Nothing is waiting on you." One line further it said "+1 older, still waiting on you". Both can not be true. It is like a mailbox with a note "no letters", and a letter behind the note.

Now the top says "0 need you, 1 older" and "Nothing newer is waiting on you." So you know at once that there is still one. If you tap the line about it, the list opens and the plan is in it. Before, if you had chosen to see only the halted plans, that list could look empty. When no older plan waits on you, the page says what it always said.

To undo the change, revert it.

## A Schedule filter goes when its button goes

The dashboard has a page with all the jobs the agent does on a schedule, such as looking after a garden plan every morning. Two buttons let you see only your own jobs, or only those that came with the program.

A button is there only when it is useful: no job of yours, no button for it. But if you had chosen "Your jobs" and your last job went away, the button left and the choice stayed on. The page said "No job matches." and showed nothing, although other jobs were there. You could only get out by a tap on the other button, if there was one, and nothing told you so.

Now the choice leaves together with its button, and all the other jobs are listed again. What you typed into the search field stays, and so does the order you chose. If the page can not read the list for a moment, your choice is kept until the next good answer.

To undo the change, revert it.

## The line under a session message says what is true

On the Sessions page you can write to a running session. A small line above the text box says how it goes.

The line was wrong in two ways. After the message had arrived it still said "Sending…". It is like a tracking page that says "on its way" while the parcel is already in the kitchen. And when a message could not go out, the line said why, but the reason vanished as soon as the connection broke or came back. The text then stood in the box as if nobody had tried. Both were found in trials on 25 December 2026. Nobody has reported them.

Now the line keeps two things apart. A state, such as "Sending…" or "Live output paused", goes when it is over. A reason, such as "Not sent", stays until you try again. If both are true, both are said.

What is sent does not change. A message is not sent again by itself.

To undo the change, revert it.
