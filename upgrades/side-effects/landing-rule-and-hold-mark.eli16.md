# Group: One Rule for Both Ways to Land, and a Released Hold Takes Its Mark Along

**Part one: one rule for landing.** Before a change goes into our program, a computer runs all tests on it. If everything is fine, the change is put into the program. The program with everything that is already in it is called "main".

Sometimes we are not sure whether main itself is healthy. Then we are careful: no change goes in, except one that was tested together with exactly this main. If that test was good, main and the change work together, so there is no reason to wait. That is also how a repair gets in.

There were two doors through which a change could go in, and they had different rules. One door let such a change in. The other one made it wait. In twelve days 16 changes had to wait like this, and 13 of them were then tested a second time for nothing.

Now both doors use the same rule. A change may also go in if only our automatic releases came in between, because the program proves that they change nothing but the version. And both doors now ask three questions directly before they open: did somebody say stop? Is the rule met? Am I still the computer in charge?

What could go wrong? If the rule let in a change that does not fit, main could break. That is why it asks for the full test on exactly this main, and why every answer it cannot read means no.

**Part two: a stop that is over is really over.** We test every change before it goes into our program. Sometimes we say about a change: stop, not yet. Then two things happen. The program notes the stop for itself, and it writes the word HOLD into the title of the change, so that everybody can see it.

When the stop is over, both have to go. Until now the program first deleted its own note and then the word in the title. Once it was switched off exactly in between. Then its note was gone, but the word still stood there. When we asked it again to end the stop, it said: there is no stop. And nobody took the word away. A change that was finished had to wait 12 minutes for that.

Now it does it the other way round. First the word in the title goes, then its own note. If it is switched off in between, the note is still there, and we can simply ask again. If the word cannot be removed because the website does not answer, the program says so and keeps the stop.

What could go wrong? If the website does not answer for a long time, the change stays stopped for that long. But with the word in the title it could not have gone in anyway.
