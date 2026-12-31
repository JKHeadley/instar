# Promises are found in every message, and a long wait brings fewer empty lines

**Change class:** correction — corrects: observed: on 29 and 30 December 2026, with the real code and an invented clock, one question without an answer was told 26 times in 25 hours that nothing is new, and some lines of a trial named inner parts of the work; an overdue promise can say only that its date passed, and a long date is cut off on a phone; the words "Of those" stood behind the features ready to move up, although the count is about the features that need attention; in a trial with an invented failure, an error text that only repeats our own instructions was read as a usage limit, and all AI checks on that engine paused; a promise the agent made to a person stood in no record and was forgotten for weeks — surface: the progress lines in a chat while a person waits for an answer and the list of promises in the dashboard and the sentence under the heading of Feature maturation and every internal AI check of the server and the record of open promises of every conversation

These five small changes share no file and are tested together.

When you wait for an answer, your agent looks every half hour how the work goes and writes a line. After three hours it now says that nothing is new only every hour and a half. When something has happened, or the work stands still, you still hear it at the next look. The lines also stay closer to the words of your question.

The page Promises lists what the agent said it would do. When something was late, the list could say only that the date had passed. Now it shows the date and the time in the list. On a phone the line wraps, so nothing is cut off.

The page Feature maturation begins with a short sentence that counts things. It said that one feature is ready, and then "Of those, 2 have a fix planned", which cannot be right. It now names the two features that need attention before it counts them.

Your agent uses many small AI checks in the background. When one of them failed, its error text could repeat our own instructions, and if these spoke of a limit, all the checks paused. The server now takes away from the error what it had sent itself, and only then looks for words about a limit.

A small program writes down what the agent promises in a conversation. It read only the first answer after each message of the person, and after a message from the app it read nothing more of that conversation in Telegram. Now it reads every message of the agent once. A promise counts also when nobody asked for it. Nothing is sent to the person because of it.

To undo all five, revert the change.

## A long wait is told every ninety minutes, in the words of the question

Imagine you wait at a workshop for your bicycle. In the first hours it is good that somebody looks out of the door now and then and says: "We are still at it, nothing new yet." You know that you have not been forgotten.

But the repair takes the whole day. If somebody comes out every half hour with the same sentence, you soon stop listening. And if something really happens, you may miss it, because it sounds like all the other times.

So the helper now does it like this. For the first three hours nothing changes. After that they still go and look every half hour, but they only come out to say "nothing new" every hour and a half. If the wheel is on, they tell you the next time they look. If the work stands still, they say that too.

There was a second thing. Sometimes the helper said: "They have finished the bottom bracket shell." You had only asked whether the bicycle will be ready for the weekend. Now the helper hears your question first and answers in your words: "The part with the pedals is done, the brakes are still to be checked."

And if the mechanic has found something but is still checking whether it is true, the helper only says that something was found and is being checked. What it is belongs in the answer, once it is certain.

If the workshop closes for a moment and opens again, the helper remembers when they last spoke to you. At night they stay quiet, as before. And when your bicycle is ready, that is the end of the waiting.

To undo the change, revert it.

## Overdue promises show when they were due

When you have several open promises, the list helps you decide which one to look at first. The words “due date passed” told you that something was late, but you had to open that promise to learn whether the deadline was yesterday or weeks ago. You then had to go back and open another promise to compare the two.

The list now says “was due” followed by the date and time in your browser’s local time zone. You can see the same information for promises waiting on you and for promises the agent is handling. If the outcome still needs to be checked, the line keeps that information too. A long line can continue on the next line on a narrow screen.

The date comes from the existing deadline. A promise without a deadline gets no invented date. Reading the list does not change the deadline or mark anything finished. You can still open a promise to see its history and decide what to do next.

To undo the change, revert it.

## The summary of Feature maturation names the group it counts

When you open Feature maturation, the first lines give you two different counts. One tells you how many features are ready to move up. The other tells you how many features need attention and what is happening with their repairs.

Imagine that one feature is ready to move up, while two others have repairs planned. The old summary said “1 ready to move up” and then “Of those, 2 have a fix planned”. It sounded as if two of the one ready feature needed repairs. The numbers came from different groups, but you had to inspect the individual rows to work that out.

The sentence now starts with the group it describes. In this example it reads “Of the 2 features that need attention, 2 have a fix planned that hasn’t started.” When only one feature needs attention, the line says whether its repair is planned, under way or still missing a plan.

You can open the same rows for details. No feature changes stage and no repair starts when you read the summary.

To undo the change, revert it.

## An error that repeats our own words is not read as a usage limit

The server asks an AI helper many small questions a day. Each question comes with instructions, and some of the instructions say: "watch for the words usage limit".

Sometimes the helper stumbles. Then it can read our instructions back to us, with "error" in front. The server listened only for the words "usage limit", heard them, and thought: the helper is worn out for today, nobody may ask it anything for a while. So all other questions waited, although the helper was fine.

Now the server first takes away everything it had said itself. Only what the helper adds counts. If the helper really says "I have reached my limit", the server pauses as before.

One case is hard. Now and then our own question already holds the sentence "you have reached your limit", because we ask about a screen that shows it. If the helper then says the same sentence, nobody can tell who is speaking. Then the server changes nothing: it starts no pause and ends none. The next question makes it clear.

To undo the change, revert it.

## The agent keeps in mind what it promises in any message

An agent often writes that it will do something later: send a list tomorrow, book a table when the date is fixed. A small program reads the conversations and writes such promises down, so that they are not forgotten.

That program had two gaps. It read only the first message of the agent after each message of the person. If the agent promised something in a later message, or without being asked, nobody wrote it down. And it remembered how far it had read by the number of the message. Messages sent from the app have much higher numbers than messages in Telegram. After one message from the app, the program believed it had already read everything that came later in Telegram.

Now it reads every message of the agent once and remembers the time of the last one. It waits until a conversation has been quiet for two hours, so that it can read the messages together. A promise counts also if nobody asked for it. A step in the agent's own work does not count, and the same promise said three times is written down once.

Nothing is sent to the person because of this. A promise that is found is only written down, for the agent itself. The program does not go back over old conversations.
