# Side-Effects Review — Per-job advisor model

**Version / slug:** `job-advisor-model`
**Date:** `2026-11-28`
**Author:** `echo (engine feature optimization session)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

Engine Optimization's on-purpose step for 2026-12-04 is the first real use of Claude Code's advisor. A job can now set `advisorModel` (`opus|sonnet|haiku|fable`, `src/core/advisorModel.ts`).

- **Loaders:** both job loaders refuse any other value by name, as they do for `thinkingMode`.
- **Carrying the value:** the legacy loader, `jobMigrate`, the agentmd manifest (authority) and its frontmatter key (decorative), `buildPerSlugManifest`, the built-in installer (an operator's value survives a reinstall) and the portable-job key set all carry it.
- **Scheduler:** `JobScheduler` passes it to `SessionManager.spawnSession`.
- **Headless launch:** the headless Claude Code builder puts `--advisor <model>` immediately before `-p`.
- **Rerouted interactive launch:** the rerouted interactive job lane appends it.
- **Other engines:** any other engine records `not-supported`, and an out-of-enum value records `invalid` and sends nothing.
- **Launch record:** it gains `requested.advisorModel` and an `advisorModel` entry in `applied` or `dropped`. `captureLaunchRecord` adds a `not-supported` drop for any future launch path that does not handle a requested advisor. An applied advisor corroborates only when its value directly follows `--advisor`.
- **Evidence counter:** `launchIntentEvidence` now counts only `thinkingMode` entries, so an advisor on any job is not read as thinking-mode evidence.
- **Awareness:** an entry, `src/data/awareness/job-advisor-model.md`.

Tier 1: off unless a job sets the field; a revert undoes it. Spec and ELI16: `docs/specs/job-advisor-model.md` and `.eli16.md`.

## Decision-point inventory

- Loader enum check on `advisorModel`: add. It is the same closed-enum load refusal as `thinkingMode`, an invariant over the four aliases the flag accepts.
- Launch builder send-or-drop: add. It is a translation that is recorded either way and gates no message or action.
- `launchIntentEvidence` feature filter: modify. It narrows an existing graduation counter to the feature it measures. That counter has no runtime caller today.

## 1. Over-block

A job naming a full model id (for example `claude-opus-5-5`) is refused at load. That is intended: only the aliases are accepted, so a typo cannot reach the CLI. The loader error names the field and the allowed values.

## 2. Under-block

- The record says "sent", not "used". `applied` means the flag was on the command line. Whether the executor consulted the advisor shows only in the run's own usage rows (`advisor_message`). The trial reads those.
- A job that falls back to Codex runs without an advisor. It is recorded `not-supported`, so the trial can tell those runs apart.

## 3. Level-of-abstraction fit

The setting sits beside `thinkingMode` and goes through the same launch builders and launch record, which is the existing layer for per-job engine flags. A machine-wide settings key (`advisorModel` in the Claude settings) was rejected because it would change every session on the machine.

## 4. Signal vs authority compliance

No new authority. The loader refusal is the existing invariant pattern for a closed enum, and the builder only translates. The evidence-counter change narrows a signal to the feature it measures.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point. Both decisions are deterministic invariants over closed enums, classified in the spec.

## 5. Interactions

- **Flag placement:** the headless splices (`extraClaudeFlags`, MCP config, continuity, confinement) all insert before `-p`, so the prompt stays last with or without `--advisor`.
- **Topic sessions:** they never pass the field, so no conversation launch changes.
- **thinkingMode:** both features can be set together and are recorded independently.
- **Graduation counter:** before the filter, an advisor entry on any job would have made `evaluateLaunchMechanismGraduation` fail. Now covered by a test.
- **Self-action gate:** not applicable. Nothing here kills, retries or restarts.

## 6. External surfaces

- **Job history:** `GET /jobs/:slug/history` launch records gain the new fields. The fields are additive, and readers already tolerate unknown entries; `JobRunHistory.boundLaunchRecord` does not look at the feature.
- **The engine:** the CLI receives one more flag for jobs that set it. Probed on Claude Code 2.1.332 on both lanes (see the spec's evidence section).
- **Spending:** the advisor's tokens count toward the plan's limits.

## 6b. Operator-surface quality

No operator surface. Not applicable.

## 6c. Delight the user

Screenshots: no visible change. The person sees a job report as before. The difference is in the job's own cost record.

## Framework generality

The setting goes through the framework abstraction: one neutral per-job field, translated or dropped by each engine's launch builder, the same shape as `thinkingMode` (Standard: Framework-Agnostic, and Framework-Optimizing). It is correct for every framework:
- **claude-code** (headless and interactive builders): sends `--advisor <model>`. The advisor is a Claude Code feature, so this is the framework-optimizing path.
- **codex-cli, gemini-cli, pi-cli, grok-build**: they have no advisor. Nothing is sent, their argv and env are byte-identical to a launch without the field (unit-tested for every one), and the record says `not-supported`. A run that falls back from Claude to Codex therefore runs normally and is visibly a run without an advisor.
- **A future framework**: the default is `not-supported`, because the helper sends the flag only when the launching builder is Claude Code's. A new engine with an advisor-like feature would add its own translation beside this one.

## 7. Multi-machine posture (Cross-Machine Coherence)

unified: the value lives in the job manifest, which follows the job to whichever machine runs it, including through the private portable-job transfer. The launch record is per run, published through the pool-readable job history. An older receiving machine refuses the key at portable import (`unknown-manifest-field`), which is disclosed in the spec's rollback section.

## 8. Rollback cost

A revert. An older loader ignores an unknown manifest key, so a manifest still carrying `advisorModel` launches without the advisor. It does refuse an unknown frontmatter key, so the trial sets the field in the manifest only.

## Conclusion

Safe to ship as Tier 1.

## Second-pass review (if required)

**Reviewer:** independent subagent, read-only (no tests run), 2026-11-28.

Round 1: concern raised, no blocking code defect. The findings and what was done:
1. The flag was proven headless only, while jobs may take the rerouted interactive lane. I probed the interactive lane, and the evidence is now in the spec.
2. The thinking-mode graduation counter would fail once another job carried an advisor entry. It now filters to `thinkingMode`, with a test.
3. Loose corroboration: `--model opus` could stand in for `--advisor opus`. The advisor value must now follow its own flag.
4. A stale comment. Reworded as a backstop.
5. Nothing found to fix.
6. Nothing found to fix.
7. An older machine refuses the key at portable import. Now disclosed.
8. No test covered the scheduler handing the setting to the session launch. Added a scheduler hand-off test.
9. Nothing found to fix.

Round 2: **Concur with the review.** All round-1 fixes verified; no new defect. One non-blocking note kept: the scheduler hand-off test waits a fixed 50 ms after `triggerJob` (the pattern `JobScheduler.test.ts` uses); poll instead if it ever turns flaky.

## Evidence pointers

- `tests/unit/job-advisor-model.test.ts`, `tests/unit/job-launch-spawn.test.ts`, `tests/unit/job-launch-evidence.test.ts`, and the job-launch, builder and budget files listed in the PR body. Each batch was five whole files on the M5 via the heavy-work wrapper, and every batch exited 0.
- `tests/integration/job-advisor-model-roundtrip.test.ts`, for the helper host.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect. Not applicable: this is a new capability in shipped code.
