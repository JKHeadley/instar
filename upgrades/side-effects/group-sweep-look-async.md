On 24 December the check for leaked keys in an agent's own files held its server for 17 seconds within an hour, 8.3 of them in one five-minute window.
It looks at each of about 29,000 files in every pass; that look no longer stops the server while the disk answers.
Left out: listing the folders, which blocks for a shorter time, and how often the check runs.

# The check for leaked keys no longer holds up the server

**Change class:** correction — corrects: observed: on 24 December between 19:30 and 20:30 Pacific the credential sweep's look at its files held one server for 17 seconds in five five-minute windows, 8.3 seconds in the worst, in logs/sync-calls.jsonl — surface: the five-minute line in logs/sync-calls.jsonl no longer lists lstatSync at CredentialSweepRunner.pass

## Summary of the change

Tier 1. One line in `src/core/credentialSweepRunner.ts`: the look at a listed file is `fs.promises.lstat` instead of `fs.lstatSync`. The method around it was asynchronous already.

## Decision-point inventory

None. Which files are listed, when a file counts as unchanged, and what is masked stay the same.

## 1. Over-block

It blocks nothing.

## 1b. Simplest robust route

A setting would not remove the harm: a longer interval makes the same standstill rarer, not shorter. Looking at several files at a time would be faster, but it needs a limit and an order; one after the other is enough.

## 2. Under-block

The pause between files already existed, but it only came after 20 ms of work and could not interrupt a single slow answer. Listing the folders still uses blocking calls; it appeared once in the same hour, with about two seconds, and is left as it is.

## 3. Level-of-abstraction fit

The change stands where the call was made.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing changes: no new signal and no new authority.

## 4b. Judgment-point check

None.

## 5. Interactions

A file can change between the look and the check, now by a little more time than before. The check itself asks for both again before it reads, as before, and a later change is seen in the next pass. Two passes cannot overlap: a running pass makes the next one return at once, as before. A pass can take longer, because other work comes in between.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No page and no message.

## 6c. Delight the user

An agent that answers more evenly while its disk is busy.

## 7. Multi-machine posture

Each server checks the files of its own machine, as before.

## 8. Rollback cost

A revert. Nothing is stored differently.

## Self-action

None is added. The interval of the check stays as it is.

## Related work

#4496, which made the same check give way between files.

## Seen before

The same check held a server up on 9 December; #4496 repaired the long stretches between files, not the single slow answer.

## Class-Closure Declaration

n/a: no recurring defect class is claimed.

## Tests

Unit: a file that was checked before is looked at without a blocking call, and a key added later is found; a file that disappears between the listing and the look is reported and the others are still checked. The existing end-to-end case starts the real server with the check on. No integration case is added, because no route changes.

## Constitution check

One run at 21:19 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, one advisory finding and no code change asked for.

- **"Judgment Within Floors":** the pause after 20 ms of work is a fixed number without a proven need for exactly that value. It is older than this change (#4496) and this change does not touch it. It refuses nothing: it only decides after how much work the other tasks of the server get a turn, and a pass checks every file at any value.

## Second-pass review

**Reviewer:** Echo's session for operations, not the author, on the evening of 24 December. It passed the code: two passes never overlap; the check asks for size and time again before it reads, so a file that grows during the look is looked at again in the next pass; a file that has gone is reported as unreadable, as before; the wait between files existed already, so a stop in the middle of a pass is nothing new.
