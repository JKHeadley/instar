# Feedback history cannot be quietly erased (plain-English overview)

## What is wrong today

Each design rule that came from the owner's feedback is listed in the Design Standard's changelog, with the feedback record it came from. Nothing checks that the changelog names the right rules for each record, or that a later edit does not delete a record or drop a rule it once linked. History can be lost without anyone noticing.

## What already exists

The previous change taught the design tools to read feedback records and check that records and rules point at each other.

## What changes

A second reader compares two versions of the repository, before and after a change. It reports a feedback record that was deleted, a rule that a record used to link but no longer does, and a changelog row whose rules do not exactly match the record it names. It reads rule ranges such as "DS-PARITY-1 to DS-PARITY-5" as the real rules in that range, and rejects malformed rule names instead of guessing. In the changelog, the one combined row for DF-0002, DF-0003 and DF-0004 is split into one row each, so every row names a single record.

## Safeguards

- It only reports. It cannot block a merge, change a file, or switch on any design check.
- It does not judge who sent the feedback or whether it is genuine.
- It can be removed on its own with nothing stored to clean up.

## What you need to decide

Nothing. This is one approved part of the design check project, tracked as CMT-158.
