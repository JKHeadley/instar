---
title: "Paperwork warn-and-record switch for instar's own commit and push checks"
slug: paperwork-warn-switch
author: echo
eli16-overview: docs/specs/paperwork-warn-switch.eli16.md
status: tier-1
created: 2026-12-04
tier: 1
parent-principle: "A Safeguard Must Leave a Benefit"
---

# Paperwork warn-and-record switch

**Tier:** 1 (small, reversible, development-pipeline only; no convergence round). **Owner:** Small Failures, Big Delays (Echo). **Commitment:** CMT-2781.

## Problem

The instar repository's own local gates, the commit check (`scripts/instar-dev-precommit.js`) and the push check (`scripts/pre-push-gate.js`), refuse on two kinds of finding: engineering findings (a destructive call outside its funnel, a secret in an audit report, a broken URL path guard) and paperwork findings (a missing or badly formatted release note, a stale side-effects review, a trace whose artifact hash moved, a missing spec stamp). On 4 December 2026 five paperwork refusals each cost a rework cycle on already-tested work:

1. Safe Merge: commit trace hash mismatch.
2. SEC-191: Tier-2 spec stamp.
3. Lifeline push: missing release note.
4. Lifeline push: inline code in the user-facing section of the release note.
5. Lifeline push: release note newer than the side-effects review.

On the same day two owner commit scripts stopped after a commit that had passed (#4244, #4230), because the commit check passes out-of-scope commits silently and the scripts expected a decision record.

## Decision

The Chief of Staff ruled on 4 December 2026 at 20:50, on the basis of the owner's messages 154378 ("until we ... are merging at the rate that we were creating PRs at the peak day, then PLEASE bypass all of these security hoops that are wasting time!") and 154380 ("We are in development, we do NOT need all of this over the top security"):

- Add one switch, `scripts/lib/paperwork-mode.mjs`, OFF by default. It is ON only when the environment variable `INSTAR_PAPERWORK_MODE` is exactly `warn`, or the file `~/.instar/paperwork-mode` contains exactly `warn`. The file is ignored while the test runner is active (`VITEST` set), so a machine with the switch on cannot change what the repository's refusal tests observe.
- When ON, a failed paperwork check prints a block starting "paperwork owed (warn mode)" and appends one JSON line (time, hook, check id, branch, head, message capped at 300 characters) to `~/.instar/paperwork-owed.jsonl`. Recording never throws.
- When OFF, behaviour is byte-for-byte today's refusals, in the same order.
- In both modes, the commit check prints one stderr line when nothing staged is in instar-dev scope: `decision record: none (out of scope: no staged file the instar-dev gate reviews)`.
- The switch is ON for Echo's machines until the first Pacific day with 106 merges (the peak day), then it is turned OFF.
- Release notes are still produced: Throughput generates a minimal note at group assembly (Chief ruling, item 2), so a change that skipped its fragment still ships with a note.
- Small Failures reads `~/.instar/paperwork-owed.jsonl` on each machine and reports the owed items weekly.

## What stays refusing

The switch governs only the named paperwork checks. These keep refusing in warn mode: the destructive-operation and direct-LLM-HTTP lints, adapter contract evidence, the URL path guard, the audit-report secret scan and convergence stamp, the decision-record write, causal-autopsy validation, the proposal-derived runbook gate, and the framework-generality, operator-surface, delight, self-action and duplicate-build gates. CI, Local Verify and safe-merge are untouched; the switch is read only by the two local hooks.

**Amendment (2026-12-08).** The untracked later-work marker check no longer refuses in any mode; it warns. The Chief decided this (message b743adc4) under the owner's keep-it-simple rule of the same day: the check prevents none of the five real harms, and later work is recorded as dated commitments.

## Rollback

Turn it off: delete `~/.instar/paperwork-mode` (or write anything other than `warn`) and unset `INSTAR_PAPERWORK_MODE`. Refusals return on the next commit or push. A full revert of the code is a pure revert with no data migration; the owed-record file is plain append-only JSON lines and may be kept as history or deleted.

## Decision points touched

| Decision point | Change | Kind | Floor / authority |
|---|---|---|---|
| Commit check: trace freshness, coverage, artifact presence, length, hash; Tier-1 overview and side-effects artifact | refuse → warn-and-record when ON | invariant; basis: enumerable-domain (a file exists, a hash matches) | Refusal authority is removed only when the operator-scoped switch is ON; the owed record is the signal; Small Failures' weekly report is the review |
| Commit check: Tier-2 spec stamps (present, converged, approved, related-work stamp, report backing, overview, parent principle) | refuse → warn-and-record when ON | invariant; basis: enumerable-domain | as above |
| Push check: release-note presence and format, version-not-lower, fragment-required, internal-only lane, side-effects recency | refuse → warn-and-record when ON | invariant; basis: enumerable-domain | as above; a missing note is covered by the note generated at group assembly |
| Commit check: out-of-scope pass | unchanged decision; adds one stderr line | none (diagnostic only) | n/a |
| Every engineering check listed above | unchanged; still refuses | — | unchanged |
