# Side-effects review for deferring failed update migrations

Change class: correction — corrects: migration by the running updater after a candidate child fails — surface: shadow-install activation

## Decision points

A promoted package still returns a restart-needed result. Its migration uses the exact promoted CLI and explicit project directory. An absent target, child failure or malformed result defers migration to installed startup and leaves the previous migration marker in place.

## Over-block

An update whose child has no explicit target now waits for installed startup to migrate. Valid targets retain the existing structured result and warning handling.

## Under-block

Already-running older updaters can still execute their in-memory migrator. Stable publication remains subject to separate legacy-client containment.

## Level-of-abstraction fit

The running updater selects and starts the candidate executable. The installed candidate owns its migration.

## Signal vs authority compliance

A successful promotion is evidence that the files changed. It is insufficient to establish a completed migration or serving readiness.

## Judgment-point check

No new heuristic or approval authority. The target and executable requirements are deterministic.

## Interactions

The shadow is already promoted. A deferred child leaves the prior marker unchanged so candidate startup can reconcile.

## External surfaces

The existing update result preserves its success and restart-needed fields after promotion. The diagnostic records migration deferral.

## Multi-machine posture

Only an updater that has loaded the correction gains this behavior. The attended Studio upgrade and legacy fleet containment remain separate.

## Rollback cost

Downgrading could reintroduce the original unsafe fallback. Prefer a corrective build and retain the stable publishing hold until containment clears.

## Second-pass review

Identity concurred on source tree 926b797b9b24f83127de2876582d378fdcf66404, including the four failure cases and preserved hook and marker assertions.

## Class-closure declaration

The corrected updater no longer executes a migration through the prior process, a PATH-selected Instar executable or a targetless retry. This does not change running legacy clients.
