# One command updates every machine, the lead last (plain overview)

## What was asked

Putting a merged build on Echo's four Macs was done by hand, one machine at a time, and took hours. The Chief of Staff asked for one simple, repeatable way to do it.

## What this change does

It adds one command, run on the lead machine, that installs the signed build of one commit on each other machine first and on the lead last. Before installing anything, it checks once that the build really is the signed one published for that commit. After each machine it checks that the machine is back and on the right version before moving on. It stops at the first problem without touching the remaining machines, so a build that does not start costs one follower and never the lead.

Separately, a scheduled job that is cut short by a planned restart is no longer counted as a failed job; the cut run still shows in the job's history as interrupted.

## What it does not do

It adds no new way in: the install route sits behind the same login as every other route, and it installs only the exact build whose fingerprint was checked. A machine whose install fails keeps running its old build. Nothing is sent to any person.

## How it was checked

One independent reviewer read the change for real harm only and found none.
