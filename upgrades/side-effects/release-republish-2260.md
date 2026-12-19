# Side-Effects Review — republish the 1.3.2260 changes in a verifiable release

**Version / slug:** `release-republish-2260`
**Date:** `2026-12-19`
**Author:** `echo (Gap Fixes builder)`
**Second-pass reviewer:** `Ladder Operations (non-author, one review)`

**Change class:** no-behaviour-change — release note only: one upgrades/next fragment so a new release is cut from a verifiable build; no source, test or config change

## Summary of the change

1. One release-note fragment, upgrades/next/release-republish-2260.md. A release is published only when a landing carries such a fragment, and #4789's own fragment was consumed by 1.3.2260.
2. 1.3.2260 (published 2026-12-19 15:23:36Z) was refused at staging by the installer (Chief 2d23f8df): its desktop build checked out a commit other than its source, so the built tree could not be proven equal to it. The refusal stands; this change only gives the next release a fragment so it carries #4788 and #4789 from a build that can be checked.
3. Ordered by the Chief of Staff (80ea0d33, 2d23f8df), admitted right after mur1.

## Decision-point inventory

None. No code, test, hook, workflow or setting changes.

## 1. Over-block

No issue identified: nothing is checked or refused by this change.

## 2. Under-block

No issue identified. If the next release's build is again unverifiable, the installer's staging refusal still stops it; this change does not weaken that check.

## 3. Level-of-abstraction fit

A release note is the only input the publish workflow uses to decide that a release is due, so this is the layer the decision is made at.

## 4. Signal vs authority compliance

No authority added or removed.

## 5. Interactions

The publish workflow folds every upgrades/next fragment into the next release's guide. If another fragment lands first, both are folded into one release, which is fine.

## 6. External surfaces

One more patch version on npm, whose guide says it republishes 1.3.2260's changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

No runtime state. Machines take the release by their normal install path, paired if the verifier fingerprint changed.

## 8. Rollback cost

None to roll back: a note. A bad release is skipped by the installer's refusal as 1.3.2260 was.

## Migration parity

None needed: no agent-installed file changes.

## Unverified, stated plainly

That the next publish run builds verifiably is not proven by this change; the installer's staging check decides it.

## Second-pass review

**Reviewer:** Ladder Operations (one non-author review), 19 Dec 2026: two wording edits to the note (f12b9377), applied in b775d9fe; PASS (11d71224).
