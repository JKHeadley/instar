---
title: Contributor Checks
description: Read-only CLI checks for Instar contributors, run before a build, before a pull request, and when CI turns red.
---

These commands help when you change Instar itself. They only read: they never push, merge, or edit files.

## Before you build: is someone already on it?

```bash
instar dev:claim-check src/core/SessionManager.ts --keywords session reaper
```

Lists open pull requests and recently merged ones that touch the same paths, plus any spec under `docs/specs/` that matches the keywords. Run it before you start. Two sessions fixing the same thing in parallel is the most expensive way to lose a night. By default it only advises and always exits 0. `--strict` exits 1 on any overlap, so a script can stop on it.

## Before a pull request

```bash
instar dev:preflight
```

Runs lint and the CapabilityIndex discoverability tests, and warns about any new route prefix in your diff. It only reports. Fix what it reports before you open the pull request.

If you work in a session bound to a project, open the pull request with:

```bash
instar dev:open-pr --title "Short title" --body "What changed and why"
```

It reads the project worktree before pushing, pushes, opens the pull request with a `Project:` line, and then links the pull request to the project for purpose review. If the link step fails, it says so, and the push and the pull request still stand.

## When CI is red

```bash
instar dev:ci-failures 2874
```

Prints the exact failing tests for a pull request (file, line, and assertion), read from the GitHub check-run annotations. Use it when `gh run view --log` comes back empty. Before you patch a failure, check whether `main` fails the same way. A failure that also happens on `main` is not caused by your change. Fix it in its own change, or tell whoever owns `main`.

## When a node process is hot

```bash
instar dev:profile-node <pid>
```

CPU-profiles a running node process through the inspector and prints its hottest JavaScript functions, which macOS `sample` cannot see. Never run it on a live agent server. The profiler can crash it, and it leaves a loopback inspector port open until that process restarts. For a live server, read `logs/sync-calls.jsonl` or the boot slow-callback log instead.
