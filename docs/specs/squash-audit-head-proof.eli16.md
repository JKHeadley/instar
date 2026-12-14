# Squash audit proof against the tested PR head: plain overview

## What this is

When a pull request lands on main, the test line would normally test main again from scratch. That full run takes a long time. To save it, the verifier can give "equal-tree credit": if the exact files that landed were already tested and passed, the landing counts as green without a new run.

One of the conditions for that credit concerns the audit files: the audit reports in `docs/audits`, the standards registry, two audit scripts, and the test that checks the audit reports. The verifier must prove these match a check that already passed.

## What already exists

The only proof accepted until now was "these files are unchanged from the commit the change was tested on top of". The parent was green, so files equal to the parent's were already checked.

## What went wrong

Today two group landings (#4674 and #4675) each added a new audit report. Their audit files were therefore not unchanged from the parent, and both were refused credit. Each paid a full main run, even though its own tested run had read and passed that very report.

## What is new

The audit test reads each report from the tested pull request's head commit. So there is a second, equally strong proof: "these files are byte-for-byte equal to the tested head's". If they are, the tested run read exactly the files that landed and passed them. A later main run of the landed commit does fewer audit checks than the tested run, never more, because it compares the commit with itself. So it cannot fail where the tested run passed. The verifier now accepts either proof. The old one is tried first, and the comparison uses the same exact GitHub tree read as before.

## Safeguards

- Nothing is skipped on trust. A skip still needs an exact file-level match with a run that passed.
- If neither proof holds, the landing is refused and a full run is queued, as today.
- All the other credit conditions are untouched (same tested tree, same verifier, same policy, lease and head checks).

## What the reader needs to decide

Nothing beyond the normal review. This is a narrow correction in one condition, with two new tests: credit given when the inputs equal the head, and refusal when they match neither.
