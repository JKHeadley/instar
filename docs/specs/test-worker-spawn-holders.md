---
title: "Each test worker gets its own spawn-cap holders file"
slug: "test-worker-spawn-holders"
author: "echo"
parent-principle: "Test Identity Never Enters Production State"
eli16-overview: "test-worker-spawn-holders.eli16.md"
status: "draft"
---

# Each test worker gets its own spawn-cap holders file

## Problem

`src/core/hostSpawnSemaphore.ts` counts LLM subprocess slots in one host file, `defaultHoldersPath()` = `~/.instar/host-spawn-holders.json`. The live agent on a test machine uses the same file. A test that reaches the semaphore (any provider built through the spawn-cap wrapper) without isolating it waits on the live agent's slots and fails with `LlmCapacityUnavailableError ... (acquire-timeout) after 5000ms` when the agent is busy, and it writes test holder records into the agent's file. Main fixed this one test file at a time by mocking `os.homedir` (#4064, #4100, #4130, and the llm-circuit-breaker-chokepoint, spawn-cap-forkbomb-lifecycle and antigravity-oneshot tests). Each new test that reaches the semaphore can bring the fault back.

## Change

1. `defaultHoldersPath()` reads `INSTAR_HOST_SPAWN_HOLDERS_PATH`. It uses that path only when the value is absolute and the home in use is the real account home (`os.homedir() === os.userInfo().homedir`). A fixture home (mocked `os.homedir`, or `HOME` set to a temp folder) keeps `<fixture>/.instar/host-spawn-holders.json`, so the existing per-test isolations and their assertions are unchanged. Unset, the result is exactly the old path.
2. `tests/vitest-setup.ts` (the setup file of all four vitest configs) creates one temp folder per worker process, sets the variable to a file inside it after the `INSTAR_*` strip, and removes the folder at process exit, the same pattern as the per-process `CODEX_HOME`.

## Harm removed

Tests no longer read or write the live agent's spawn-cap file (the owner's running agent state), and the acquire-timeout reds that blocked unrelated changes in the merge line stop for every test file, present and new.

## Production behavior

No production code path sets the variable; the default path is byte-identical. The lock file stays `<holdersPath>.lock`, beside the holders file.

## Tests

`tests/unit/test-setup-hermetic-spawn-holders.test.ts`: the setup path is absolute, under `os.tmpdir()` and outside `~/.instar`; an un-isolated semaphore uses it; a mocked fixture home keeps its own path; the variable unset gives the old path; a relative value is ignored.
