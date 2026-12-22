<!-- bump: patch -->

# Opus 5.6 and Sonnet 5.6

## What Changed

Instar now knows Claude Opus 5.6 (`claude-opus-5-6`) and Claude Sonnet 5.6 (`claude-sonnet-5-6`). A topic, a session or a default can be set to either by its exact id. Before this, both were refused as unknown.

- The shipped Claude defaults move to them: the `opus` and `sonnet` ids in `src/core/models.ts`, the headless adapter's tiers, and the default tier of model-tier escalation.
- On update, an agent whose saved default is exactly `claude-opus-5-5` moves to `claude-opus-5-6`, once. This covers `sessions.frameworkDefaultModels`, the escalation pair and the Claude reviewer pin. Any other saved value is left alone, and so is a pin on one topic.
- The feedback review accepts Opus 5.6 as its Claude reviewer, and still accepts Opus 5.5 for a machine that has not moved yet.
- Both models have their own list price, the same as the 5.5 models. Without it their usage would have been priced as Opus 5 and Sonnet 5.

## What to Tell Your User

I now use the newest Claude Opus and Sonnet. If my default was Opus 5.5, it moved to Opus 5.6 by itself. Sessions that are already open change when they next restart. Conversations you set to a particular model keep it.

## Summary of New Capabilities

Opus 5.6 and Sonnet 5.6 can be chosen for a topic, a session or a default.

## Evidence

Live probe on 2026-12-21: both ids answered on Claude Code 2.1.352, 2.1.353 and 2.1.354. The two older versions print an `unrecognized_model` note and still answer. Unit tests cover the lists, the aliases, the prices, the reviewer pin and both sides of the update step.
