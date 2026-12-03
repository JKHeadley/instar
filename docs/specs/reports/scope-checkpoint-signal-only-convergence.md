# Convergence Report — Scope checkpoint as a signal, not a Stop block

Spec: `docs/specs/scope-checkpoint-signal-only.md`. Author: echo (Project Alignment session). Assigned by the Chief of Staff on 29 Nov 2026 at 07:18 PT (message 6fdecf00), as the follow-on to the per-session counter (PR 4136).

## Cross-model review: PARTIAL (codex-cli, GPT; Gemini not signed in)

GPT reviewed rounds 1 to 12. Rounds 1–5 found "serious issues", rounds 6–9 "minor issues", round 10 "no issues". Round 11 was a confirmation pass on late edits and found one design issue, which was fixed. Round 12 found "no issues". The per-round JSON is in `docs/specs/reports/scope-checkpoint-signal-only-r<N>-gpt.json`.

## How the internal review ran

The authoring fork could not start subagents, so the six internal angles were applied in-session by the author each round:
- security;
- scalability;
- adversarial;
- integration;
- decision-completeness;
- lessons-aware.

They used code reads of the generated hooks, `init.ts`, `installCodexHooks.ts`, the Codex canary and the parity test. The Standards-Conformance Gate ran twice, on the draft and on the near-final spec. Every flag it raised is answered in the spec's "Standards conformance" section.

## ELI10 Overview

Instar reminds a coding session to re-read its plan after about 20 edits. Today it does that by refusing to let the session stop. That's too strong for a guess based on counting, so this change shows the reminder in the session's context instead, straight after the edit that triggered it, and never refuses a stop. The rest of the work makes sure the reminder can't spam, can't come back as a block, and can't leave an install broken during an update or a rollback.

## Original vs Converged

**The draft:**
- moved the reminder to the collector's added context;
- made the Stop hook a no-op;
- assumed both shapes of output were fine;
- triggered only on the edit that crossed 20;
- planned to remove the Claude Stop registration later.

**The converged design:**
- **Output:** only the documented `hookSpecificOutput.additionalContext` shape, with no top-level `decision`, and empty stdout on every other path.
- **Triggering:** any qualifying increase while over 20 is a chance, not just the crossing. Headless job sessions are excluded, as today.
- **Ordering:**
  - write the count;
  - re-read and re-check;
  - record the checkpoint, bound to the reset epoch;
  - run a bounded active-job lookup, with a visible marker when it is unavailable;
  - do a final epoch and depth check before printing.
- **Epoch binding:** the checkpoint file is bound to the reset epoch, so a stale writer can't carry a cooldown or dismissals into a new epoch. Legacy files keep today's rule exactly.
- **Registrations:** both Stop registrations stay, with the no-op body, so upgrade and rollback need no settings migration.
- **Settings repair:** the updater adds missing managed collector entries and fixes their timeout from 5000 seconds to 5. It does this only once the no-op Stop body is installed.
- **Script replacement:** both scripts are replaced atomically, the Stop body first. Fresh installs now get both scripts from the start.
- **Graduation:** a failed graduation is fixed forward and never restores the block. The result has two independent readers.

## Iteration Summary

| Round | GPT verdict | Main DESIGN findings (resolved) |
|---|---|---|
| 1 | serious | fresh installs lack the scripts; upgrade leaves the collector unregistered; the reset race; an unbounded lookup |
| 2 | serious | updater registration repair; a stale writer in a new epoch; the 5000-second timeout |
| 3 | serious | rollback reads a stale epoch's cooldown (accepted: one delayed nudge) |
| 4 | serious | partial upgrade leaves a mixed pair |
| 5 | serious | non-atomic script writes; an old writer erases a newer cooldown |
| 6 | minor | a mixed pair on rollback (stated: today's behaviour or quieter) |
| 7 | minor | repaired installs on rollback (stated: the old code's intended behaviour) |
| 8 | minor | registration repair during a failed upgrade (now gated on the no-op body) |
| 9 | minor | a concurrent plan read during the lookup (final depth check) |
| 10 | no issues | — |
| 11 | serious | graduation recovery could reinstall the block (now collector-only recovery) |
| 12 | no issues | — |

Standards-Conformance Gate, draft:
- Judgment Within Floors
- Never Silently Cut
- Framework-Agnostic
- Verify the State
- Maturation Path
- No Deferrals

Standards-Conformance Gate, near-final:
- Judgment Within Floors
- Never Silently Cut
- A Safeguard Must Leave a Benefit
- Framework-Agnostic
- Verify the State
- Maturation Path
- Signal vs. Authority

Each one is answered in the spec.

## Proportion

The accepted residuals each cost at most one delayed reminder or one repeated paragraph of context. None causes a block, a reminder storm, data loss or a broken install:
- parallel collectors in one batch;
- a writer pausing inside the check-to-rename gap;
- a stale cooldown read once after a full revert;
- a suppressed reminder keeping its cooldown.

## Left out of scope

- Codex reminder delivery is tracked as CMT-2452.
- Threshold tuning is not part of this change.

## Convergence Verdict

**Converged.** GPT reported no issues in round 10 and again in round 12, after the last change. No open questions remain for the owner.
