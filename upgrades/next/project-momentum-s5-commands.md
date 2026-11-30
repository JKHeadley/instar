# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S5 of Project Momentum step 1: typed checks (docs/specs/project-momentum-registry-additions.md §5.2). It is off by default.

- **`MomentumCommandPolicy.ts`** is an allowlist of exact command shapes: `vitest run <test files>`, `jest <test files>`, `tsc --noEmit [-p <path>]` and `eslint <paths>`, with a short flag list per tool. Everything else is refused, and a refusal is couldn't-check. There are no shells, package scripts or `npx` flags.
  - The tool runs from the project's own `node_modules/.bin`.
  - Paths must be plain relative paths inside the tree, away from the agent's secret and config files.
  - An empty test list is refused.
  - Test runs get a JSON reporter.
  - The environment comes from an allowlist of names, minus anything secret-like or loader-related.
- **`MomentumCommandRunner.ts`** runs a node's command check:
  - only on the machine that wrote the node, with ownership checked before and after the run;
  - one run in flight per node revision, at most every 30 minutes, with a durable `started` record first;
  - always in the sandbox, whatever the session's framework;
  - with every path and the artifact checked against their real paths, and never in the agent home as a workspace;
  - while holding a host test-runner slot.
  A pass needs exit 0 and, for a test run, a reported test count above zero with no failures. Results are server-only `check-result` records written as `origin-runner`, with scrubbed output.
- **`MomentumCheckService.ts`** runs accepted checks:
  - command checks on their origin machine, once accepted and again on the session's request;
  - PR-merged and CI-green checks on the lease holder, terminal readings only.
  Couldn't-check backs off, and a check with no reader is recorded once.
- **Wiring** lives in `src/server/projectMomentumChecksRuntime.ts`: the pinned sandbox runtime with the feedback executor's confinement, the semaphore, the credential scrubber and session ownership.
- **New session routes:**
  - `POST /work/projects/:key/momentum/checks` asks for a check, only for a node in the project's own tree;
  - `POST /work/projects/:key/momentum/env-allowlist` stores variable names only: mode 0600, machine-local, in a hashed file name.
- **The judge** never reads a couldn't-check or `started` record as a result.

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that runs a project's own tests to prove a step is done. The server runs them, never the project, inside a sandbox, and only a short list of test and check tools is allowed. A step only counts as passed if tests actually ran. It stays switched off until the rest is built and tested.

## Summary of New Capabilities

- `POST /work/projects/:key/momentum/checks`: a project session asks for its node's check to run. Off by default.
- `POST /work/projects/:key/momentum/env-allowlist`: a project session lists the environment variable names its checks may use. Off by default.

## Evidence

- tests/unit/MomentumCommandPolicy.test.ts: the allowlist shapes, the bypasses it refuses, npx flags, flag lists, empty test lists, paths and secrets, the environment, test counts, failure classes.
- tests/unit/MomentumCommandRunner.test.ts:
  - the tree's own binary, test slots, started markers;
  - no tests run never passes;
  - origin and ownership;
  - no framework or cwd guessing, and the agent-home refusal;
  - real-path checks; always sandboxed; scrubbed failures; the environment; in-flight joining and the floor.
- tests/unit/MomentumCheckService.test.ts: accepted only; origin only; reruns on request; requests kept inside the floor; couldn't-check backoff; no-reader recorded once; read-only checks.
- tests/unit/projectMomentumChecksRuntime.test.ts: the 0600 allowlist file and hashed names.
- tests/integration/project-momentum-write-routes.test.ts: the two routes, including a node that isn't in the project's tree.
- tests/unit/project-momentum-wiring.test.ts: the S5 wiring.
