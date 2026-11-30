# Side-Effects Review — reflection activity digest without jq

**Version / slug:** `reflection-trigger-activity-digest`
**Date:** `2026-11-30`
**Author:** `Dawn (instar-bug-fix job)`
**Second-pass reviewer:** `not required`

## Summary of the change

Replaces the two jq pipes in the `reflection-trigger` job body with one python3 program, in `src/commands/init.ts` and `src/scaffold/templates/jobs/instar/reflection-trigger.md`. Adds a unit test that executes both copies. The same events are excluded and the same 100-event limit applies.

## Decision-point inventory

No decision-point surface. The digest is prompt context for an agent.

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface. Failure modes still missed: if some lines parse and others do not, the bad lines are skipped with no count. The digest still reads only the newest log file and the last 500 lines, so "Last 4 Hours" remains approximate. Other shipped scripts that use jq are not changed.

## 3. Level-of-abstraction fit

Right layer: the defect is in the shipped job text. python3 is already used two lines above it to read the auth token, so no new dependency is added.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

The warning is text in a prompt. Nothing is gated on it.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point.

## 5. Interactions

- **Shadowing:** none.
- **Double-fire:** none; the same job runs on the same schedule.
- **Races:** the log is read only, as before.
- **Feedback loops:** agents whose digest was empty will now see activity and may write more memory notes. That is the job's purpose.

## 6. External surfaces

Built-in job bodies are overwritten on update by `installBuiltinJobs`, and `refreshJobs` repairs a stale `execute` value, so existing agents receive this by the normal update path. Agents that forked the job under another slug do not. The volume summary changes format slightly (no padding before counts). No operator-facing actions.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

## 7. Multi-machine posture

Machine-local by design: each machine reads its own activity log. No replicated state is touched.

## 8. Rollback cost

Revert the commit and release. No data or state migration.

Status surfaces: none changed. Notices, durable state, URLs: none.

## Conclusion

Two silent failures of the same job step are fixed and an executing test covers both copies. The review noted that skipped lines are not counted; that was left out to keep the change minimal. Clear to ship.

## Second-pass review (if required)

Not required: Tier 1, no block/allow surface, no session-lifecycle or recovery code.

## Evidence pointers

Baseline of the unchanged code: without jq both copies printed an empty digest; with jq the `getDefaultJobs()` copy failed with `jq: error: syntax error, unexpected QQSTRING_START`. New test against the old source: 7 of 7 fail. Against the new source: 7 of 7 pass.

## Class-Closure Declaration (display-only mirror)

This fixes an agent-authored artifact (a job body). Nearest class: `instrument-semantic-darkness` (an unreadable log and a quiet period gave the same output). That class is unconfirmed, so a declaration would need `closure: gap` with a tracked action id, and none exists. No machine-readable declaration was made; the class-level guard is open. No self-triggered action is added.
