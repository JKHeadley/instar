# Incoming report summaries are counted and do not start repairs

## What Changed

The part of Instar that receives reports from other installations now takes over a short fixed summary of each one: the kind, one name from a fixed list of parts of the program, the version, a number and the time. It marks the summary as processed, so that it is counted and does not enter the list of faults to repair. A report that cannot be read leaves only a fixed note with the reason.

## What to Tell Your User

If your agent collects reports from other installations, it now keeps only a short count of each one, without the text. Reports written on your own machine keep their text and are worked on as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 26 December 2026 a summary could enter the same queue as a detailed issue. Without the change seven new or changed cases fail, as planned: four unit, two integration and one end-to-end. With it 177 unit, four integration and 27 end-to-end cases pass. Not covered: reports that were stored earlier keep their text.
