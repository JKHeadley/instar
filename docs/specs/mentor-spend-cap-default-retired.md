---
title: "The retired mentor spend cap stops being re-added by the defaults pass"
date: 2026-12-08
author: echo (Small Failures, Big Delays; CMT-2936)
eli16-overview: mentor-spend-cap-default-retired.eli16.md
parent-principle: Migration Parity
---

# The retired mentor spend cap stops being re-added

## Problem

`migrateRetireDeadMentorConfig` in `src/core/PostUpdateMigrator.ts` deletes the unread config key
`mentor.dailySpendCapUsd` and records the marker `mentor-dailySpendCapUsd-retire-v1`. On every update,
`migrateConfig` runs first and applies the shipped defaults add-missing, and those defaults
(`SHARED_DEFAULTS` in `src/config/ConfigDefaults.ts`) still list `dailySpendCapUsd: 0.5`. On the first
update the key is added and then deleted. On every update after that it is added again and the marker
skips the delete, so every agent updated twice carries a spend cap that nothing enforces. Fresh installs
get it too, because `getInitDefaults` reads the same list.

Harm removed: a config key that reads as a spending limit but limits nothing, in every agent's config,
and a retirement migration that does not hold.

## Design

1. Remove `dailySpendCapUsd: 0.5` from `SHARED_DEFAULTS`. The line becomes a one-line comment so the
   line numbers pinned by `tests/unit/lint-dev-agent-dark-gate.test.ts` do not shift.
2. Change the retirement marker to `mentor-dailySpendCapUsd-retire-v2`. Agents already marked v1 run the
   retirement once more, which removes the restored copy. With the default gone, nothing adds it back,
   and the v2 marker makes each further run a no-op.

No other mentor default changes. No code reads the key: `MentorConfig.dailySpendCapUsd` in
`src/scheduler/MentorOnboardingRunner.ts` is in-memory only, and the same-named field in
`intelligenceCallQueue.ts` is an unrelated policy.

## Migration parity

The change reaches existing agents through the update path (the v2 sweep) and new agents through
`init` (the default is absent from the shared list). The migration stays idempotent: the marker check
runs before any write.

## Tests

`tests/unit/PostUpdateMigrator-mentor-retire.test.ts`: the shipped migration defaults no longer carry the
key; retirement followed by the real defaults pass, twice, leaves the key absent while the other mentor
defaults are still added; a config with no mentor block gets the defaults without the key; an agent
marked v1 with the restored 0.5 is swept once by v2 and left alone on the next run.

## Rollback

Revert the commit. A reverted build re-adds the 0.5 default on the next update, which is today's
harmless behaviour. No data or format needs undoing.
