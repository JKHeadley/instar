# The first characters of a check's answer stay on the machine that judged

## What Changed

The shortened record of a check no longer holds the first characters of the answer, neither in new rows nor when older ones are read.

## What to Tell Your User

Nothing changes in what you see or do. The list of past checks no longer shows the beginning of an answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One replacement in a text of at most 2,000 characters for each row that is read. A text of 400,000 characters took 2 milliseconds in a trial. 7 cases fail without the change, all with invented words: a new row of two kinds of checks keeps the answer in the full record and not in the shortened one; an older row is cleaned whole and cut at every place inside the answer, and its file stays as it was; a text that only names the field is not touched; a shortened part that is no text is left out; the count of verdicts still finds the verdict when the shortened text was cut; the reading over two machines shows the field neither from here nor from an older machine; and the running server shows an older row without it.
