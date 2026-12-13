# Paperwork Warn Switch — Plain-English Overview

> The one-line version: on the machines that build Instar, missing or out-of-date paperwork now produces a written warning and an "owed" record instead of stopping the work, while real safety checks keep stopping it.

## The problem in one breath

Before Instar's own code can be saved (a "commit") or sent up to the shared copy (a "push"), two automatic checks run on the developer's machine. Some of what they check is engineering: is there a password in a report, is a dangerous file operation going around its safety funnel. Some of it is paperwork: is there a release note, is the review document newer than the release note, does a fingerprint in a tracking file still match the review document. On 4 December 2026 paperwork alone stopped five pieces of finished, tested work, and each stop cost a full round of rework. The owner said plainly that while the project is still in development and merging more slowly than it creates work, these hoops should be bypassed.

## What already exists

- **The commit check** — runs before every commit in the Instar repository. It refuses a commit if the required review documents are missing, stale, or do not match their fingerprints, and also refuses on real engineering problems.
- **The push check** — runs before every push. It refuses if the release note is missing or badly formatted, or if the review is older than the release note, and also refuses on real engineering problems.
- **The shared online checks and the merge tool** — run after the push, on every machine and on GitHub. This change does not touch them.

## What this adds

One switch, off unless someone turns it on for a machine. When it is on, every paperwork refusal becomes a warning printed on screen plus one line written to a small file in the home folder that lists what paperwork is owed, when, and for which commit. The work goes through. Engineering refusals are unchanged and still stop the work.

Separately, whether the switch is on or not, the commit check now says out loud when a commit had nothing for it to review ("decision record: none"), because two scripts on 4 December stopped after a successful commit while waiting for a record that was never going to exist.

## The safeguards

**Real safety checks still stop the work.** The secret scan, the dangerous-operation checks, the URL guard and the other engineering gates are not governed by the switch at all.

**Nothing is silently skipped.** Every warning is written down. The Small Failures, Big Delays project reads those records and reports the owed paperwork every week.

**Release notes still ship.** If a change arrives without its release note, a short one is generated when changes are grouped for release, so nothing ships without a note.

**Tests cannot be fooled.** The switch file is ignored while the test runner is active, so the tests that prove the refusals still work see the normal refusals.

**It is temporary.** It is on only for Echo's machines, and it is turned off after the first day with 106 merges, the old peak.

## What ships when

Everything ships in one small change: the switch, the warnings, the owed record, the "decision record: none" line, and their tests (43 passed on the Mac mini on 4 December).

## What you actually need to decide

Nothing new: the Chief of Staff already ruled yes on 4 December at 20:50, based on the owner's own messages. This overview records what that yes covers.

**A repair after review (5 December).** A reviewer found one hole: when a commit had no trace at all, warn mode let it through without checking its specs for promises of "later work" that nobody is tracking. That check is supposed to keep refusing even in warn mode. It now reads every spec in the commit in that case, so an untracked promise is still refused.

**A change on 8 December.** That untracked-promise check now warns instead of refusing, in every mode. On 8 December it cost a commit a whole extra round over one phrase, and it protects against none of the five real harms the owner named that day. Real promises are recorded as dated commitments, so the warning is enough.
