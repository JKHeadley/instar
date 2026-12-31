# The Telegram reader follows quick updates, and promises come up sooner

**Change class:** correction — corrects: observed: on 30 December 2026 more than half of the list waiting for the promise review were confirmed work orders whose day was still ahead and which another part already follows; a quiet run gets a generic reminder even when its conversation has a recent goal; after an update with a quick restart of the server the Telegram reader went on running the old version for good; the list that decides when a feature may be switched on for everyone counted a word that the log of the resume queue never writes, so a loss could not be seen there — surface: the list of rows due for the promise review of an agent and AutonomousProgressHeartbeat.remindQuietRun and the Telegram reader after an update and feature list for the maturation board

These four small changes share no file and are tested together.

Your agent looks through its open promises regularly. Until now it also read work orders between its own sessions, although each of those has its own reminder. Those now stay out of this look until their day has passed, so real promises come up sooner.

When a report on its work is due, your agent gets a private reminder. This reminder can now quote what the agent was working toward in the same conversation. The agent still has to check what it has done before it writes. If the note is too old or the conversation is unclear, the reminder stays as it was.

Your agent has a small part of its own that reads your Telegram messages. After an update this part is meant to follow by itself. When the update went very fast, it did not notice that the update was over and stayed on the old version. Now it follows in this case too, about ten minutes later.

Agents keep a list of the numbers a new feature must reach before everyone gets it. For three features that list did not fit what their records hold: one number could never be reached, and one loss could never be seen. Now the list fits, so a feature is neither held back nor let through by mistake.

To undo all four, revert the change.

## The promise review leaves a work order alone until its day is past

Nora keeps a jar of notes. On each note stands something she has promised. Every evening she takes some notes out and asks: have I done this? Does anybody still need it?

One day her brother starts to put his own notes into the jar. "Water the beans on Friday." Each of them already hangs on the kitchen calendar, and the calendar rings on Friday.

Now the jar is full. Nora reads about beans on Monday, and there is nothing to do yet. She never gets to the bottom, where a real promise to her friend is waiting.

So Nora makes one rule. A note that is on the calendar stays out of her evening look until its day is over. If Friday has gone and the beans are still dry, she takes the note out like any other. If the day was moved to Sunday, she waits until Sunday is over. But if somebody moves it a second time, she wants to look at that note herself.

A note without a day, a note that nobody agreed to, and every note somebody is waiting for, she still reads as before. The jar gets lighter, and her friend's promise comes up in time.

To undo the change, revert it.

## A quiet run can see its recent goal in a reminder

Imagine you asked an agent to compare train routes. After a long stretch of quiet work, the agent gets a private reminder to tell you how far it has got. The reminder used to give it no clue about the trip.

Now it can quote the goal from a recent summary of that conversation and show when it was recorded. The agent still has to check what it actually found. A summary can be mistaken, and a goal alone says nothing about which routes the agent has checked.

If the summary is over an hour old or the agent cannot confirm which conversation it belongs to, the usual reminder goes through without the quote. You get no additional notification.

The quote is only a hint. It is short, it may end with an ellipsis when the goal was longer, and it never tells the agent what to do. Your own words in the conversation still decide.

To undo the change, revert it.

## The Telegram reader also follows an update after a quick restart

In a house there are two helpers. One sits in the office, the other stands at the door and takes the letters. When a new rule book arrives, the helper in the office takes it at once. The helper at the door waits until it is quiet and then fetches the same book.

There is one rule for the helper at the door: “While the sign CLOSED FOR A MOMENT hangs on the office, stay where you are.” That is sensible, because somebody has to be there for the letters.

But the sign was taken down only by a person who had seen the office empty. The helper in the office has become very quick. The book is changed before anybody looks, so nobody ever saw an empty office, and nobody took down the sign. It hung there for hours, over a door that was open all the time. The helper at the door obeyed it and went on with the old book.

Now the sign counts for five minutes only. That is as long as it was always meant to count. After that the helper at the door looks whether the office is open and quiet, waits the usual five minutes, and fetches the new book.

No letter is lost by this. The helper goes only with empty hands, and a letter that arrives in those few seconds waits in the letter box.

To undo the change, revert it.

## Three features are judged by what their records hold

At the end of each month Mrs. Alma counts how many umbrellas were lost at the swimming pool. Her list says: "Count the notes with the word GONE." It is always zero, and she is proud.

Then her grandson looks into the box. The lifeguard never writes GONE. He writes LEFT BEHIND, and there are several of those notes.

Mrs. Alma crosses out the wrong word and writes the right one. She also crosses out the rule that she may only judge after twenty rainy days a month, because it never rains that often. Four are enough.

On the back of the list stands the new gate that is meant to turn people away one day. Mrs. Alma writes beside it: "Only when we know every door." The builder had said so from the start, but nobody had put it on the list.

The pool is the same as yesterday. But now her list tells the truth.

To undo the change, revert it.
