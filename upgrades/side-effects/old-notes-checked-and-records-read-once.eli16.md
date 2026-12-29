# Old open notes are checked, and fewer old rows and records are read again

**Change class:** correction — corrects: observed: on 29 December 2026 old notes of an agent still said that something was open or waiting, many without a date, and the regular memory review had no step for them; on 29 December 2026 the server of an agent stood still for 1.1 to 1.4 seconds when a person wrote in a long conversation, because every earlier row was opened; on 29 December 2026 about half of the standstills of the server longer than one second, seen in half an hour, held repeated reads of the whole record of projects, and the longest of these took 1.5 to 2.2 seconds — surface: the regular review of the memory file and the first moments after a person sends a message and the reading of the record of projects

These three small changes share no file and are tested together.

Your agent keeps notes so that it still knows tomorrow what matters today. Some of them say that something is open, although it was done long ago. The regular tidying of these notes now also checks whether an old open item is still open, and new notes begin with their date.

When you write in a long conversation, your agent looks at what was said just before. Until now it opened every old message for that and stood still for about a second. Now it opens only the few it needs.

Your agent keeps a record of its projects. When it wanted to know how a project stands, it read the whole record again, many times in a row, and could do nothing else in that time. Now it remembers the record and reads it again only when something was added.

To undo all three, revert the change.

## Old notes that still say open are checked

Imagine a kitchen with a big board on the wall. Everybody who cooks there writes on it what is still open: "Waiting for the plumber." "The oven is still broken." "Milk is ordered."

The plumber came long ago. The oven works again. But nobody wiped the board. The next cook reads it, believes every word, and orders pizza because the oven is broken.

The worst thing is that no line says when it was written. "Waiting for the plumber" could be from this morning or from last year.

Somebody already tidies the board twice a day. Until now they looked for double lines and for things that do not exist any more. Now they do one thing more. They look at each line that says "open" or "waiting" and has no date, or a date older than two weeks. Then they go and look: does the oven work? If it does, the line is corrected or wiped. If it is still broken, the line gets a small mark in front: "checked today", and how to check it next time.

Two rules protect the board. What the owner of the kitchen wrote there is never changed. And a date that says when something happened stays, because it belongs to the story. Only an earlier "checked" date is replaced.

If the tidying cook is not sure, the line stays as it is. A wrong wipe would be worse than an old line.

And whoever writes something new puts the date in front, so that nobody has to guess any more.

Nobody is called for this, and the owner does not have to do anything.

To undo the change, revert it.

## Judging a new message opens a few earlier rows

Imagine a librarian with a very thick guest book. Whenever a visitor asks something, the librarian wants to know what was said just before. So the book is opened at the end and read backwards.

Twelve lines are enough. They fit on one small card, and more is never written down. But the librarian had an odd habit. After the twelfth line the reading went on, page after page, back to the very first day. Not because those pages were needed. Only to write at the bottom of the card: "so many lines are not shown here."

As long as the book was thin, nobody noticed. Then it grew. Now every question made the whole library wait for a second, because the librarian was turning pages and could not hear anybody.

The repair is simple. The librarian stops when the card is full. The number of lines that are not shown is easy: all lines in the book minus the lines on the card. Nobody has to turn a page for that.

One thing matters more than the rest: the last thing the librarian said to this visitor. Perhaps it was a question, and the visitor is answering it now. So as long as the card has a free line, this one is looked for, even if it stands far back.

And one small thing changes. Sometimes a tiny old line from far back slipped into the last free corner of the card. After a hundred pages the librarian no longer looks for such crumbs.

You do not have to do anything. The library just stops holding its breath.

To undo the change, revert it.

## Unchanged records are read once

Imagine a class with a diary. Every day somebody writes new lines at the end, and nothing is ever torn out. After some months the diary is thick.

The teacher often wants to know: how is the project with the school garden going? The answer is somewhere in the diary. So a pupil takes the book, reads it from the first page to the last, and answers.

A minute later the teacher asks about the class trip. The pupil starts again at page one. Then comes a question about the sports day. Page one again. While the pupil reads, nobody else in the class gets an answer.

The odd thing is that nobody wrote anything in between. The diary was exactly the same all the time.

Now the pupil does it differently. After reading the whole book, the pupil remembers what is in it, and also how thick it was and when somebody last wrote in it. At the next question the pupil only looks at the cover. Still as thick, nobody has written? Then the answer comes at once. Is there a new line? Then the book is read again.

Three rules make this safe. If a page could not be read, the pupil remembers nothing and tries again next time. If somebody wrote while the pupil was reading, the pupil gives the answer but does not rely on it later. And if the diary gets far too thick to remember, the pupil reads it each time, as before.

The answers are the same as they always were. They only come sooner, and you do not have to do anything.

To undo the change, revert it.
