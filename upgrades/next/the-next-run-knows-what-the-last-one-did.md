# The next run of a job knows what the last one did

## What Changed

Every job that a model runs is told how to leave a note for its next run. Without a new note, the next run sees the time, the result and the last words of the run before, and below it the newest older note with its date. Notes no longer appear in the report to a person.

## What to Tell Your User

A job picks up where its last run stopped. Its reports to you hold the result and not its notes to itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The nine listed cases show this before the merge. After the installation the session that ordered it reads the start of two runs of one job: the first is told about notes, the second sees the first. A week later it counts how many jobs left a note. Nine cases fail without the change: a first run is told how to leave a note; a failed run shows its last words before the older note with its date; a skipped run does not hide an older note; a sentence in an old result that sounds like an order stays inside quotation marks; a note that did not fit is mentioned; and in four cases a note stays out of the chat report, the stored result and the e-mail, while it is kept for the next run. One older test wanted the second start text of a job to equal the first, letter for letter. That can no longer hold, because the second now carries the record of the first. The test leaves that one block out on both sides and still wants everything else to be equal.
