# The cost page no longer makes the server count every request

Instar keeps a book of the tokens it uses. Each request to a model is one line in it. On one computer the book has about 1.4 million lines and is 1.7 GB large.

The console has a cost page. At its bottom a small strip says how complete the numbers are, for example how much of the use could be matched to a conversation. For this strip the page asks the server one question. To answer it, the server went through the book three times and read another table as well.

The server can do only one thing at a time. While it counted, it did not answer anybody: no message, no other page, no other computer. Once this was measured at 16.7 seconds. On this computer nobody was allowed to open the cost page while an important test was being prepared.

The odd part is that the strip never showed the numbers from the long counts. So the server now leaves them out. The answer says plainly which three numbers are missing and how to ask for them, so that nobody takes a missing number for a zero. Who needs them adds `?full=1` to the question and gets the old answer, with the old wait.

The other table is now counted from its index, a short list that the database keeps anyway. That gives the same numbers in a few thousandths of a second.

What does not change: every number on the cost page, and what is written into the book. Nothing is stored or converted. To undo the change, revert it.

What stays open: the page also reads two other books, and how long that takes was not measured. And the full answer still stops the server while it counts. No page and no job asks for it by itself today.
