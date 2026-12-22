# Opus 5.6 and Sonnet 5.6 side effects

**Slug:** `claude-opus-sonnet-56`
**Date:** 2026-12-21
**Author:** Echo
**Change class:** capability — ladder: not applicable: an owner decision adds two Claude models and moves the shipped Claude defaults to them, there is no switch to stage
**Second-pass reviewer:** echo-bugs-codex-sessions-refuse-agent-me (Echo Bugs), the non-author reviewer; concurred on 2026-12-21

Tier 1. The owner asked on 2026-12-21 (14:05 PT) that instar support and use Opus 5.6 and Sonnet 5.6, and that sessions on Opus 5.5 move to Opus 5.6.

- **Over-block.** Nothing new is refused. The closed model list and the two reviewer lists only grow.
- **Under-block.** The list check stays exact: an unlisted Claude id is still refused `off-enum`.
- **Shipped defaults.** These were Opus 4.8 and Sonnet 4.6, not the 5.5 models: `ANTHROPIC_MODELS`, the headless adapter's API map and the default half of the escalation pair. All move to 5.6. The escalated half (`claude-fable-5`) and the design lane (`claude-fable-5-2`) do not change.
- **Not changed.** The benchmark-pinned routing reserve `claude-sonnet-4-6` in `src/data/llmBenchCoverage.ts`, and the benchmark id table, stay: those rows rest on measurements of that exact model.
- **Migration parity.** `migrateOpus56Default` moves four settings when they hold exactly `claude-opus-5-5`: `sessions.frameworkDefaultModels['claude-code']`, both halves of `models.tierEscalation.frameworks['claude-code']`, and `specConverge.reviewers.anthropic.model`. It runs once, by a marker in `_instar_migrations`. A saved escalation default of `claude-opus-4-8` is left alone, so an agent that already saved the old shipped pair keeps 4.8 there; escalation is off by default. Two sentences in an installed CLAUDE.md move to the new names by exact match.
- **Topic pins.** A topic pinned to Opus 5.5 keeps it. This change does not rewrite `topic-profiles`.
- **Interactions.** The feedback review recorded a fixed `claude-opus-5-5` in its pass reason. It now records the Opus that reviewed. Readers match only the prefix `pass:feedback-routing-v1:`, so older rows still read as passed.
- **Older Claude Code.** 2.1.352 and 2.1.353 answered on both ids with an `unrecognized_model` note on stderr, so no version floor is needed.
- **Behaviour of the models.** Claude Code 2.1.354 starts both at medium effort, and an effort saved for a 5.5 model does not carry over.
- **Spend.** List prices equal the 5.5 models. The prices come from the Claude API reference bundled with Claude Code 2.1.354 (cached 2026-12-10); the public pricing page could not be fetched on the day.
- **Layer and authority.** Fixed lists and exact-match edits. No judgment point is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local config, moved on each machine when it updates. Between updates one machine may default to 5.6 and another to 5.5; the machine-coherence row shows that difference, and both ids are accepted everywhere on an updated machine.
- **Rollback.** Revert the commit and release. A config already moved would then hold an id the older list does not know, so the default is dropped at the clamp and the session starts on the account default. Set the default back to `claude-opus-5-5` in that case.

## Seen before

- **Searched:** main's source and history for `opus-5-5`, `KNOWN_CLAUDE_MODEL_IDS` and the model manifests.
- **Found:** the same list lagged a model release on 2026-09-06 (the Claude 5 family), 2026-09-24 (Opus 5.5) and 2026-11-09 (Fable 5.2).
- **Differs:** this also moves saved defaults on installed agents, which the earlier additions did not. It does not make the list follow releases by itself.
