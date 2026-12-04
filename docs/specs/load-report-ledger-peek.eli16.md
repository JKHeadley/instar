# The load check stops reading a big file every 15 seconds: plain-English overview

## What this is about

Every 15 seconds, each Echo server checks how busy its machine is. One question in that check is whether the machine's test runner is already full. To answer it, the server was also reading a log of every test-runner event, all of it, at once. That log grows to about 5 megabytes before it starts a new one. On Justin's Laptop it was 4.8 megabytes tonight. While the server reads it, it can't do anything else, and a profile from 27 November showed this read taking up almost half of a 37-second freeze.

## What changes

The "is the test runner full?" question now reads only the two small files it needs: the settings and the list of current holders. It never opens the event log. A comment in the code already said this check must not read that much; now it doesn't.

Separately, when the event log is read for other purposes, such as the status page, Echo now reads it backwards from the end, only as far as the last few lines it needs, instead of the whole file.

## Safeguards

The answer is exactly the same as before, and a test checks it both when the runner is free and when it's full. The new backwards read gives exactly the same lines as the old full read, and tests compare the two on many kinds of file, including unusual characters that sit right on the edge between two pieces. An independent reviewer checked the first version and found it correct; its suggestions, a sharper test for those edge characters and two small safety touches, are in. Nothing about the files, the settings or what the server does with the answer changes.

## What a reader needs to decide

Nothing beyond the usual review. It can be undone by reverting it.
