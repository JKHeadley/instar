<!-- bump: patch -->
## What Changed
Four small changes stop promise and order records from piling up with copies and finished work.
- A dated message sent to several sessions at once used to record one order per recipient, because each copy has its own message id. Orders captured from a message now take their id from the message's subject, sentence and due minute, so every copy maps to the same order and only one row is kept. A message addressed to the configured Chief of Staff conversation is a report, not an order, and is no longer captured, but only when that conversation is set in follow-through settings.
- A promise can now name the pull request that delivers it (verification method pr-merged with a reference like owner/repo#123). Every 10 minutes the server checks each such promise it owns, and closes it once the pull request has merged. An open, closed-unmerged or unreadable pull request leaves the promise open.
- The failure-callout investigator job now looks for an open promise that already covers the same fix before opening a new one, so one problem is tracked under one id.
- The generated memory file no longer fills its slots with per-session digest notes. They stay stored and searchable. A hand-written memory file is never overwritten.

## Why
On 8 December one message to 11 sessions had made 11 order rows (413 such rows in all), 32 open promises were already done because their pull request had merged, and repeated failure callouts had opened several promises for one fix. Real, owed promises were buried, and 23 passed a hard deadline unnoticed.

## What Stays the Same
Promises without the new verification method behave exactly as before. Nothing is deleted: existing duplicate rows stay until closed by triage, and session digests stay in semantic memory. Follow-through copies of overdue orders to the Chief of Staff stay off unless that setting is configured.

## What to Tell Your User
Nothing needs telling. Your agent's list of open promises gets shorter and more accurate over time; nothing changes in how you talk to it.

## Summary of New Capabilities
A promise can be tied to a pull request and closes itself when that pull request merges.

## Evidence
Unit tests: tests/unit/orders-capture-one-per-instruction.test.ts (the capture id is stable across spacing, case and seconds, and differs by instruction or due minute; copies to several recipients record one order; two instructions stay two orders), tests/unit/CommitmentTracker-pr-merged.test.ts (closes on merge with the pull request as evidence; open, closed-unmerged and unreadable pull requests stay open; the regular sweep never closes these promises; a malformed reference is refused), tests/unit/MemoryExporter-session-digests.test.ts (digests skipped by default, opt-in flag, a stale generated file is replaced, a hand-written file and an empty store leave the file untouched).
