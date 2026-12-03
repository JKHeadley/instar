# Side-effects — scope checkpoint as a signal, not a Stop block

Spec: `docs/specs/scope-checkpoint-signal-only.md`, converged in 12 rounds and approved. It is stacked on PR 4136, `docs/specs/scope-coherence-per-session.md`.

## 1. What files/state does this touch at runtime?

- **Generated hooks** (always overwritten): `.instar/hooks/instar/scope-coherence-collector.js` and `scope-coherence-checkpoint.js`. On update each one is replaced atomically, by writing a temp file and renaming it over the target. The checkpoint goes first, and the collector is written only if that succeeded.
- **`<key>.checkpoint.json`**: the collector now writes it, and it gains the field `epoch`, set to the collector's `resetAt`. The server's reset still rewrites it, and now stamps `epoch` too.
- **`.claude/settings.json`**: instar's managed collector entry is added on each missing Edit, Write, Bash, Read or Skill matcher, and its timeout is set to 5. This happens only when the installed checkpoint is the no-op body. Stop, custom entries and their order are untouched, and Codex settings are untouched.
- **Fresh installs**: `installHooks()` writes both scope scripts, reading the port from `config.json`. `init` registers the collector with timeout 5.

## 2. Does it change any functional behavior?

- **No more Stop block.** Sessions are no longer blocked on Stop by the scope checkpoint. The reminder becomes PostToolUse added context after the eligible edit. Thresholds, cooldown, minimum age and the headless exclusion are unchanged.
- **New wording.** The reminder describes the number as implementation depth, frames the questions as optional, and drops the "dismissed N" line. A cut document name ends in "…".
- **Silent ordinary path.** The collector's ordinary path prints nothing instead of `{"decision":"approve"}`. Claude Code treats both as allow.
- **Visible lookup failures.** An active-job lookup that is slow, oversized or answered with anything but 200 now shows "(active job: not available)".

## 3. What happens on failure / weird input?

Every failure gives a later nudge or no reminder, never a block:
- a failed count write, a failed checkpoint write, or a reset at any step;
- a depth drop during the lookup;
- an unreadable identity.

The Stop body can't block whatever it's given. A collector killed by the 5-second timeout after recording costs one delayed reminder.

## 4. Migration parity — do existing agents get it?

Yes.
- Both scripts are always-overwritten built-ins.
- The settings reconciliation runs in `migrateSettings()`, after `migrateHooks()`, and is idempotent; a test pins a second run as a no-op.
- The awareness entry is rebuilt on every update.
- `migration-parity-hooks.test.ts` no longer exempts the scope pair: fresh installs and updates write the same files.

## 5. Could it spam / flood / burn resources?

No. There is at most one reminder per 30 minutes per session. A parallel batch can repeat it once per racing collector, which is accepted and pinned. The lookup is bounded at 1.5 seconds and 16 KB. The no-op Stop body costs one short node process per Stop.

## 6. Rollback / off-switch?

Revert. The next update writes the previous blocking body back, and the Stop registrations never moved. The added collector entries and the 5-second timeout stay, and they are valid for the old code too.

A stale old-epoch cooldown can delay one nudge by up to 30 minutes after a revert; a test pins that against the PR 4136 body. A repaired install that had no collector entries starts counting under the old code, as that code intended.

There is no flag, because the change only removes an authority.

## 7. Concurrency / ordering?

Racing collectors may each print, leaving one checkpoint file. A reset can land between the last re-read and the rename; the checkpoint it publishes then carries the old epoch, so it suppresses nothing. An old-epoch writer never overwrites a newer epoch's checkpoint, except inside the narrow check-to-rename gap, which costs one extra reminder. All of these are pinned by deterministic interleaving tests.

## Signal vs. Authority

This change removes the feature's one blocking decision point. A count of edits is heuristic evidence, and under Signal vs. Authority it may inform a session but must not refuse its Stop.

- **The trigger.** The trigger (20 actions, a 30-minute cooldown, a 5-minute minimum age and the headless exclusion) is now signal-only. The session reads the reminder and decides what to do.
- **No new gate.** No new gate is added.
- **Baseline unchanged.** The checkpoint body isn't in `scripts/blocking-decision-surfaces-baseline.json`'s population, since it is generated inside `PostUpdateMigrator.ts`. The lint stays clean with no change to the baseline.
- **Graduation.** A failed graduation is fixed forward on the collector. No recovery path brings the block back.

## Blast radius

The scope reminder on every agent. The worst case is a missing or repeated paragraph of context, never a block.
