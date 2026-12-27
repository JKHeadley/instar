# What stands in the shared intent file and reaches no session is named

## What Changed

If a line of your shared rules does not reach your agent, your agent now sees which line it is.

## What to Tell Your User

Nothing to do. If your agent tells you that a line is not passed on, write it as a list item under one of the known headings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 26 December 2026: the parser before and after the change read 20,000 generated files without wrapped items the same way every time, and every place it named was a line with text that nobody took. Then every line of 20,000 more files, with items that go on in the next line, got a mark of its own: each of the 88,550 marks either arrived in the start text, or was named as left out, or was named as checked only; none was lost and none was named twice. Our own file of shared rules reads the same before and after, item for item. New cases cover: a sentence, a numbered line and a second section of the same name; a file in which no heading is known; an item that goes on in the next line; the section Identity; a clean file, comments, an unfilled template and no file, which report nothing; one line at most; and the same over both routes, once with the whole server. Nine cases fail without the change.
