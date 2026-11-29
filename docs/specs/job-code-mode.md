---
title: "Per-job Code Mode: a job can run with Claude Code's Code Mode on"
slug: "job-code-mode"
author: "echo"
tier: 1
eli16-overview: "docs/specs/job-code-mode.eli16.md"
approved: true
approved-by: "Chief of Staff, 2026-11-28 (messages 15d22a08: route A, and 3e6074bd: run the trial on agent-owned job sessions, not a person's conversation); Tier 1, agent-approved under Rule 82"
depends-on: "job-advisor-model (stacked on its branch; merges after it)"
---

# Per-job Code Mode

## Problem statement

Engine Optimization measured Code Mode on 2026-11-27: on ten realistic coding tasks, run three times each with it on and off, every run finished. With it on, the cost per finished task was 23% lower (17% by the median), and it was cheaper on all ten tasks. The guard test also passed: hooks see the whole script and every inner call, and they block guarded actions inside a script. The next step is a one-week trial on real agent work. The Chief of Staff asked that the trial not need the owner's approval, so it runs on agent-owned jobs, not on a person's conversation (message 3e6074bd).

Three facts limit how Code Mode can be switched on (probed 2026-11-28 on Claude Code 2.1.332):
- It turns on only from the process environment at launch, `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`. A settings-file `env` block is read too late.
- It runs only in an interactive session. `claude -p`, the normal job lane, stays off.
- Each login shows a one-time consent screen first. It is stored in `<login>/.claude.json` as `codeModeCaveatsAcceptedV1` and `codeModeAutoModeCaveatAcceptedV1`. A session that reaches that screen waits there.

## Proposed design

- A job may set `codeMode`, either `on` or `off` (`CODE_MODE_SETTINGS`, `src/core/jobCodeMode.ts`). Both loaders refuse any other value by name. The value is carried everywhere `advisorModel` is: the legacy loader, `jobMigrate`, the manifest (authority, with a decorative frontmatter key), `buildPerSlugManifest`, the built-in installer (an operator's choice survives a reinstall), and the portable-job keys. `JobScheduler` passes it to `spawnSession`.
- `spawnSession`: a Claude Code job with `codeMode: 'on'` that is not confined asks for the interactive job lane itself (the existing subscription reroute path), whatever `subscriptionPathMode` says. The same capacity and memory gate still decides. Under `off` or `auto`, a refusal falls back to headless, as it does today. When no subscription-path reroute is in force, the refusal is reported only internally (`SessionManager.codeModeJobLane`), and it is not counted toward the reroute lane's "reroute is dead" alarm (F6), because there is no reroute to be dead.
- A Code Mode job keeps at least its declared duration on that lane: the lane's default 45-minute cap becomes `max(45, the job's expectedDurationMinutes)`.
- If a Code Mode launch never becomes ready and its pane still shows the Code Mode consent screen, an internal report names the likely cause: the seeded consent keys no longer match the Claude Code version. The prompt is then not typed into that screen, and the session holds one lane slot until its lifetime cap (acceptable for a trial of two jobs).
- On that lane, before launch, the login's one-time Code Mode consent is pre-answered. `ensureInteractiveReady` gains a `codeModeConsent` option that seeds the two consent flags, the same idempotent, atomic, credential-preserving write that already seeds the onboarding and bypass-permissions flags. It is used only when the launching job asked for Code Mode. This applies to the pinned pool home, and to the default login when no pool account is used. It is skipped under vitest, because the default login is the operator's real home.
- The interactive Claude Code builder adds `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` to the launch env. The launch record says `applied` (env channel). Otherwise the record says `dropped`, with one of these reasons:
  - `headless-lane`: headless Claude Code, when the reroute was refused;
  - `not-supported`: another engine, or a confined job, whose emptied environment could not carry the switch. That is enforced by a record backstop;
  - `invalid`: an out-of-enum value. A job set to `off` sends nothing.
- Topic sessions never pass the field.

## Evidence

- **Savings and guards:** the 2026-11-27 savings test (60 of 60 runs passed, 23% cheaper per finished task) and the guard test (10 of 10 guarded actions blocked with Code Mode on and off).
- **The switch:** the 2026-11-28 settings-env probe showed no REPL tool, which proves the variable must be in the launch environment.
- **The consent keys:** read from a real login that had accepted the consent.

## Trial plan (after merge)

The trial runs on agent-owned jobs on the Studio, other than security-review, which has the advisor trial. The candidates are `feature-maturation-review` (about 14 minutes a run) and `throughput-improvement` (twice a day). Each is compared with its own earlier runs on tokens, requests and run time. Caveat: the trial also moves these jobs from the headless lane to the interactive lane, so requests per run are reported next to tokens. It runs for one week from the day the manifests are set, and the result goes to the Chief of Staff and Project Alignment.

## Decision points touched

| Decision point | Classification | Notes |
|---|---|---|
| loaders refuse an out-of-enum `codeMode` | invariant; basis: enumerable-domain; evidence: the setting is on or off | Same rule and path as `advisorModel`. |
| a Code Mode job asks for the interactive lane | invariant; basis: external-constraint; evidence: Code Mode never starts under claude -p | The existing capacity and memory gate still decides. |
| pre-answering the login's Code Mode consent | invariant; basis: external-constraint; evidence: an unanswered consent screen stalls the session | Only for a job that opted in; the same seeding pattern as the onboarding flags. |

## Multi-machine posture

unified: the setting lives in the job manifest, which follows the job. The consent is written into whichever login the job launches under, on the machine that runs it.

machine-local-justification: physical-credential-locality — the consent flags live in that machine's login folder next to its credentials, and are seeded there at launch.

## Rollback

A revert. An older loader ignores the unknown manifest key, so the job runs headless as before. The seeded consent flags stay in the login, which is harmless: they do nothing without the environment variable. Older machines refuse the key at portable import (`unknown-manifest-field`).
