# One list less, and the question in the history

**Change class:** correction — corrects: observed: on 24 December 2026 between 09:00 and 16:49 one agent's server stood still 15 times for 250 ms or longer (12.3 s in all) while it read the list of running programs directly; and between 16 and 24 December 2026 six messages with buttons that Telegram had accepted had no line in the history of their topic — surface: how often the server starts a blocking process listing, the history of a topic, and one text for agents about the checks of main

These three small changes share no file and are tested together.

The server needs the list of all running programs. It reads it in two ways: in the background, while it goes on working, and directly, where everything stands still until the list is there. The direct way did not know when the background way had just read the same list, and read it again. Now it takes that list if its read began less than two seconds ago. That is the age it already accepts for its own list. A check that asks for a brand new list still gets one.

An agent reads the last lines of a topic to know what was said. When it asked something with buttons, the question was sent but not written there. If the owner answered in words, the agent saw the answer without the question. Now the text is written down as soon as Telegram has accepted it. A question that was not delivered is not written down. If the writing fails, the question still counts as delivered, so it is not asked twice.

One text for agents still named the old hours after which the main version is checked again. Now it names the hours the program uses.

There is nothing to set.

## The direct checks use the process list that was just read

Imagine a school office with two clerks who both need the list of everybody who is in the building right now. The first clerk sends a messenger, goes on working, and gets the list when the messenger is back. The second clerk is stricter: when they need the list, they put down everything, walk to the entrance themselves and wait there until it is written. While they are away the whole office stands still.

Often the messenger had come back a moment ago. The fresh list was lying on the first clerk's table. But the second clerk never looked there. They only knew their own folder, and walked off for a list that already existed.

In our server the first clerk is a check that works in the background, and the second one is a check that needs its answer at once. The list is the list of all programs that are running on the computer. On one of our machines the second clerk's walks took a quarter of a second or longer 15 times within eight hours. Together that was about twelve seconds, and once more than four seconds in one piece.

Now the messenger puts a copy into the second clerk's folder. If it is less than two seconds old, the second clerk uses it. That is the same rule they already have for their own lists. If it is older, they walk as before. If the messenger came back without a list, nothing is put into the folder.

There is also a check that says "I want a brand new list, whatever lies there", because something important depends on it. It still gets a brand new list.

What we do not claim: this does not end all the waiting. Whenever the messenger has not been on the way shortly before, the second clerk still has to walk.

## A question with buttons is kept in the history

Imagine an assistant who keeps a notebook. Everything you say and everything they answer is written down there. The assistant does not have a long memory, so before each talk they read the last pages. That is how they know what you were speaking about.

Sometimes the assistant does not only talk, but hands you a small card with a question and buttons: "Shall I pause this project? Yes / Later." You could tap a button. But you could also just say: "No, leave it running, but ask me again on Monday."

And here was the gap. The card was handed to you, but nobody wrote into the notebook that it had been handed over. When you answered in words, the assistant opened the notebook, found your sentence and wondered: leave WHAT running? The question was missing.

In our system the notebook is the history of a Telegram topic. In eight days it happened six times in one topic that a card had really arrived with the owner and had no line in the history.

Now the text of the card is written down as soon as Telegram has said "delivered". The buttons themselves are not written down, because the text says what it is about.

Two things we were careful with. If a card was not delivered, nothing is written, because the notebook must not claim something that did not happen. And if the pen fails, the card still counts as delivered. Otherwise the assistant would think it had never arrived and would hand you the same card again and again.

Old gaps in the notebook are not filled in. From now on the pages are complete for these cards.

## The text about checks of main names the right hours

Imagine a shop that changed its opening hours some time ago. The shop itself works with the new hours, the staff know them, the door opens and closes on time. Only the sign on the door still shows the old ones. Whoever reads the sign gets a wrong answer, although nothing in the shop is broken.

That is what happened to one of our texts. Our tests of the main version may run on a helper machine. But after a certain time the first machine has to look for itself, so that it does not rely on the helper forever. This time was once two and a half hours. Later it was set to four hours. And if nobody has looked for a longer time, the main version counts as doubtful. That was three hours once and is six today.

The program has long been working with four and six. Only the text that an agent reads when somebody asks about it still said two and a half and three. An agent could have told its owner that something was late, although it was still in time.

Now the two numbers on the sign are right. Nothing else changes: no program runs differently, no test is dropped, no limit is moved.
