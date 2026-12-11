# Stop junk promise rows at the source — plain-English overview

## What this is

The agent keeps a list of promises (things it said it would do) and orders (dated jobs one session handed another). On 8 December that list had 968 open rows, and most of them were not real owed work. Four places kept creating junk:

1. One dated message sent to 11 sessions became 11 separate orders, because each copy has its own message id. Now every copy of the same instruction gets the same order id, so only one order is kept.
2. When a pull request merged, nothing closed the promise it delivered. Now a promise can name its pull request, and the server closes it once GitHub says that pull request is merged. If GitHub can't be read, or the pull request is still open or was closed without merging, the promise stays open.
3. The failure-callout job opened a new repair promise for every case, even when several cases needed the same fix. Now it first looks for an open promise covering that fix and reuses it.
4. The generated memory file loaded at every session start was filled with one-day session notes. Those notes are now left out of that file (they stay stored and searchable), and a hand-written memory file is never overwritten.

## Why it matters

Real promises were buried under copies and finished work, and 23 passed a hard deadline without anyone noticing.

## What already exists and what is new

The order store already merges two orders with the same id; this change just gives copies the same id. The promise tracker already has verification methods; this adds one that checks a pull request. The job and memory changes are small edits to existing files.

## Safeguards

Nothing is deleted. Existing duplicates stay until triage closes them. The Chief-of-Staff skip for orders does nothing unless that setting is turned on, and it is left off. One reviewer who did not write the code read it against current main and found no harm.

## What a reader needs to decide

Nothing. This is an ordinary correction going through the normal test line.
