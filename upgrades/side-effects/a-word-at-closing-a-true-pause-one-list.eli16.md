# Promises close with a word, a pause reads as a pause, and one list cleans the log

**Change class:** correction — corrects: observed: in the week before 27 December 2026 about half of all closed promises carried no word about what was done, and three promises to the owner that were not fully kept were among them; on 27 December 2026 a project that was paused by plan stood on the Work page as stalled for weeks; on 26 December 2026 the cleaning step for the repair log used a short list of its own beside the shared list, and its test ran a copy of the code — surface: closing a promise and the line under a project's name on the Work page and every log text written for a repair session

These three small changes share no file and are tested together.

When your agent takes a promise off its list, it now writes down what was done and where it can be seen.

A project that rests by plan says so on the Work page.

The log that a repair session reads is cleaned with the shared, maintained list as well.

To undo all three, revert the change.

## A promise closes only with a word about what was done

When an agent promises something, the promise goes on a list. When it is done, the agent takes it off the list.

Until now it could cross a line out without saying anything. It is like a workshop book in which jobs are crossed out, but nobody writes down what was repaired. Most lines are fine. But when one was crossed out too early, the book looks just the same.

Now the book asks one question before a line is crossed out: what was done, and where can it be seen? One sentence is enough, or the number of the message that delivered it. If the answer is missing, the line stays, and the agent is told in one line what to write. Nothing is lost; it just sends the answer along.

Nobody marks the answer as good or bad. The point is that a person who looks later finds a trace to follow.

A person who presses "Mark as done" on the page does not have to write anything. The button writes "Closed by hand on the page.", because that is what happened.

To undo the change, revert it.

## A paused project reads as paused, not as stalled

The Work page shows how each project is doing. One of them said "Stalled since Oct 3". That sounds as if something were broken. In truth it had been put to rest on purpose, and its own record said so.

Two people look after these projects. One keeps the book in which a pause is written down. The other walks by every day and looks whether anything moves. For the projects the second one visits, the page listened only to them. They saw nothing moving and said "stalled". They had not looked in the book.

Now the page looks in the book too. If a project is paused there and nothing moves, it says "Paused since" and the day.

If something does move in a paused project, the page says "Moving", because that is what happens. And a project that nobody paused still says "Stalled" when it is stuck. That is the one that needs a look.

To undo the change, revert it.

## The log for a repair session is cleaned with the shared list too

When the server of an agent keeps crashing, a small helper program starts a repair session. That is another AI session that looks for the cause. To help it, the helper program writes the last lines of the logs into a file.

Before it writes them, it cleans the text, so that keys, passwords and login tokens are painted over. For that it has a list of what a secret looks like. Elsewhere in the program there is a longer list, which is kept up to date and which other stored text already goes through.

Now the log text goes through both lists. The test tries sixteen kinds of invented secrets on the real program, and every one is painted over. A harmless line stays as it is.

The test has changed too. The old one had copied the cleaning code into itself and tested the copy, so it could not say anything about the real program. The new one starts the real thing, and it is much shorter.

What could go wrong? The long list may paint over a word that is not a secret. Then the repair session sees one word less, and still the rest of the line.
