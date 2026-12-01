---
title: "Per-job advisor model: a job can ask Claude Code to consult a stronger model"
slug: "job-advisor-model"
author: "echo"
tier: 1
eli16-overview: "docs/specs/job-advisor-model.eli16.md"
approved: true
approved-by: "Chief of Staff, 2026-11-28 (message 86574bd1: 'Go: build the per-job setting today as planned'); Tier 1, agent-approved under Rule 82"
---

# Per-job advisor model

## Problem statement

Engine Optimization's on-purpose step for 2026-12-04 is the first real use of Claude Code's advisor: an executor model that consults a stronger advisor model while it works (`claude --advisor <model>`, probed on 2026-11-27: it works headless, and each consult shows as an `advisor_message` usage row). The chosen trial is the `security-review` job on Sonnet with an Opus advisor, compared with its Opus-only runs.

Instar cannot run that trial today. A job can set `thinkingMode`, which the launch builders translate and record (`docs/specs/job-launch-intent-record.md`), but nothing passes `--advisor`. Turning the advisor on in the machine's shared Claude settings would change every session on that machine, not one job.

## Proposed design

- A job may set `advisorModel`: one of `opus`, `sonnet`, `haiku`, `fable` (`ADVISOR_MODELS`, `src/core/advisorModel.ts`). Both job loaders refuse any other value at load, naming the field, as they do for `thinkingMode`.
- The value is carried everywhere `thinkingMode` is: the legacy loader, `jobMigrate`, the agentmd manifest (the manifest is authority; the frontmatter key is allowed and decorative), `buildPerSlugManifest`, the built-in installer (an operator's value on a built-in job's manifest survives a reinstall), and the portable-job key set.
- `JobScheduler` passes it to `SessionManager.spawnSession`, which passes it to the launch builder of whichever lane launches:
  - headless Claude Code (`claude -p`): `--advisor <model>` immediately before `-p` (the prompt stays last);
  - the rerouted interactive job lane (Claude Code): `--advisor <model>` appended, since that argv carries flags only;
  - any other framework: nothing is sent, and the launch record says `not-supported`.
- The launch record (`GET /jobs/:slug/history` → `launch`) gains `requested.advisorModel` and an `advisorModel` entry in `applied` or `dropped`. `captureLaunchRecord` adds a `not-supported` drop for any launch path that never handled a requested advisor, so a requested advisor is never silently absent. An out-of-enum value reaching a builder is recorded `invalid` and sends nothing.
- Topic sessions never pass the field, so no conversation changes.

## Evidence that the flag works

Probed on the M5 with Claude Code 2.1.332, the version the Studio runs:
- headless, 2026-11-27: `claude -p --model sonnet --advisor opus --output-format json` consulted the advisor; the JSON `usage.iterations[]` held an `advisor_message` row;
- interactive, 2026-11-28 11:08 PT: `claude --model haiku --advisor opus`, asked to consult once, showed "Advising using Opus 5.5" and returned the advisor's answer.

## Decision points touched

| Decision point | Classification | Notes |
|---|---|---|
| loaders refuse an out-of-enum `advisorModel` | invariant; basis: enumerable-domain; evidence: the four Claude Code model aliases the flag accepts | Same rule and path as `thinkingMode`. |
| builder sends or drops the flag | invariant; basis: external-constraint; evidence: only Claude Code has an advisor | A launch translation, recorded either way. No message or action is gated. |

## Multi-machine posture

unified: the setting lives in the job manifest, which follows the job to whichever machine runs it (and through the private portable-job transfer). The launch record is per run, published through the job history, which is already pool-readable.

## Frontloaded Decisions

- The model list is the four Claude Code aliases. A full model id is not accepted, so a typo cannot reach the CLI.
- No config switch: the field itself is the opt-in, and absent means today's launch, byte for byte.

## Rollback

A revert. An older loader ignores an unknown manifest key, so a manifest that still carries `advisorModel` simply launches without the advisor. It refuses an unknown key in a job's frontmatter, so the trial sets the field in the manifest only. An older machine also refuses the key when a job carrying it is imported through the private portable-job transfer (`unknown-manifest-field`), so do not export the trial job to a machine on an older version.
