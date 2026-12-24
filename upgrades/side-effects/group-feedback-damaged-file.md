With a damaged `feedback.json`, every new problem report failed or the damaged file was overwritten (reported in #93; not counted on our machines); the new cases in `tests/unit/feedback-manager-edge.test.ts` fail on today's main.
Accept only a list, and move anything else aside under a new name before a new list starts.
Left out: the try block in the route, repair of the damaged content, clean-up of the kept file and any setting.

# Problem reports survive a damaged file

**Change class:** correction — corrects: observed: a feedback.json that holds valid JSON but no list made every new problem report fail — surface: storing problem reports

## Summary of the change

Tier 1. One function, `loadFeedback` in `FeedbackManager`. It follows #124 by gfrankgva, which returned an empty list for anything that is not a list. The next save would then have replaced the damaged file. This version renames it to `feedback.json.damaged-<time>` first. The second part of #124, a wider try block in the route, is not needed once the loader no longer lets such content through.

## Decision-point inventory

One question: does the file hold a JSON list.

## 1. Over-block

Nothing is blocked. A valid list, also an empty one, is read as before.

## 1b. Simplest robust route

No setting covers this. A check in each of the seven callers would be more code for the same result.

## 2. Under-block

A list whose entries are damaged is still accepted, as before. A file that cannot be read at all, for example for lack of rights, is left where it is, and an empty list is returned, as before.

## 3. Level-of-abstraction fit

All readers of the file go through this function.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the function only reads a shape. It decides nothing about a report.

## 4b. Judgment-point check

No judgment. `Array.isArray` answers it.

## 5. Interactions

The list is written through a temporary file and a rename, so a reader never sees half of our own write. The retry pass keeps its snapshot when a fresh read is empty, so its reports are written back as before.

## 6. External surfaces

One warning in the server log names the kept file.

## 6b. Operator-surface quality

No text for the owner changes.

## 6c. Delight the user

A report still goes through on the day something broke.

## 7. Multi-machine posture

Each machine has its own file and handles its own damage.

## 8. Rollback cost

A revert. A kept file stays where it is.

## Self-action

The rename happens once per damaged file, because the file is gone from its place afterwards.

## Related work

None on this function.

## Seen before

Once, in #93.

## Class-Closure Declaration

unbounded-self-action: not applicable. No loop, timer or retry; one rename per damaged file.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It read the draft against today's main, confirmed that a valid list, an empty list and an unreadable file behave as before and that the retry pass loses no report, and passed it.

## Constitution check

One run at 22:16 Pacific on 23 December on the side-effects record, 111 standards, one advisory finding, no code change. Afterwards only this section was added.

- **"An Instar Agent Is Always a Multi-Machine Entity", the file of one machine:** that each machine keeps its own list is older than this change and stays. Each machine sends its reports to the maintainers itself. A damaged file is a fault of one disk, so the repair belongs there.
