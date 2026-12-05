# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The machine coherence guard (`monitoring.machineCoherence`, still dev-gated dark on the fleet) no longer closes an episode as "restored" when one machine merely changes value while the pool still disagrees. Episodes now track a disagreement by dimension and key: a changed value on the same key is a silent `row-shift`. A `restored` close needs the agreement to hold for `resolveTicks` and for the new `monitoring.machineCoherence.resolveHoldMs` (default 15 minutes); a raw, not-yet-confirmed divergence on the key also keeps the episode open. Reopens match by disagreement within `reopenWindowMs`. `open` and `reopen` rows in `logs/machine-coherence.jsonl` carry `episodeStart: true`, reopen rows add `sameDisagreement` and `sinceCloseMs`, and `cap-giveup` rows carry `episodeBar: true`. The maturation ladder's fleet bar for the guard now reads reopen-share as reopens / all episode starts (20% bar unchanged) over these marked rows, with sample floors sized for real episode rates.

## What to Tell Your User

Nothing changes for most users: this guard is off by default. On agents where it runs, the "machines out of step" notices stop flickering closed and open while an update rolls across machines.

## Summary of New Capabilities

- `monitoring.machineCoherence.resolveHoldMs` setting (sustained agreement before a restored close).

## Evidence

On the development agent's log (2026-11-20 to 2026-12-04), 370 of 387 opens began within two minutes of a restored close, and all 367 checkable pairs were the same key with changed values, never real agreement. Tests: tests/unit/machine-coherence-episode-manager.test.ts (row shift, 15-minute hold with reset, raw divergence holds open, same-disagreement reopen inside/outside the window, a different key is a fresh open, ladder bar refs), tests/unit/machine-coherence-calm-narration.test.ts.
