# Side-Effects Review — Session tests wait for the state they check

**Version / slug:** `tmux-tests-wait-for-state`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: real-tmux tests sleep a fixed time and then assert, so a loaded machine turns a whole full run red — surface: six test files under tests/integration and tests/e2e; no product code`

Tier 1, test-only, reversible. Drafted as scratch copies; tests not run by the author because the coordinator owns the test slots.

## Summary of the change

Fixed sleeps that fed an assertion in real-tmux tests are replaced with the shared waitFor helper (tests/helpers/setup.ts), waiting on the same state the next assertion reads. One absence wait is kept fixed but wrapped in scaled() from tests/helpers/loadScale.ts. Files: session-lifecycle (4), session-management-e2e (16), codex-arm-self-destruct-real-tmux (1 waitFor, 1 scaled), reaper-live-tool-shell-real-tmux (1), resume-follows-account-dead-pane-e2e (1), lifecycle (1).

## Decision-point inventory

- None in product code. Each test keeps every assertion; only the wait before it changes.

## 1. Over-block

A waitFor that never sees its condition throws a clear timeout message where the old code would have failed the next assertion. In one place (the long Telegram message temp file) the old test skipped its checks when the folder was missing; it now waits for the file, which the product writes synchronously, so the case is checked rather than skipped.

## 2. Under-block

Waiting can only make a passing condition arrive later, never make a false one true: each condition is the same fact the following assertion checks, and the assertion still runs after it. The absence wait in codex-arm is longer under load, never shorter.

## 3. Level-of-abstraction fit

Uses the existing shared helpers and their one load-scale setting rather than a new per-file retry.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only change; no gate, signal or authority in product code.

## 5. Interactions

- Ready-case runs get faster: waits return as soon as the state holds instead of always sleeping up to 3 s.
- scaled(5_000) is 15 s at the default scale of 3; with the rest of that case it stays inside its 30 s test timeout. A scale above 5 would need a larger timeout there.
- waitFor caps its deadline below the running test timeout, so a stuck wait reports itself instead of a bare test timeout.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; tests only.

## 8. Rollback cost

Revert the six test files and the two notes. No state or migration.

## Remaining class for a later car

Matched by the tmux plus fixed-sleep search but not changed here: input-guard-e2e (12, tmux is mocked, waits on an in-process 500 ms timer), topic-profile-direct-spawn-lifecycle (3, mock session manager), window-lifecycle-expiry-freeze-production (2, mock sessions), feedback-inbox-lifecycle (2, already polling), pi-framework-real-binary (1, keystroke pacing), test-runner-bound-meta (1), leftoverReaper.real (1), account-follow-me-submit-code-route (1), account-follow-me-cancel-route (1), system-reviewer-e2e (1), planned-handoff-e2e (1, absence), context-wedge-sentinel-lifecycle (1, absence), confined-reroute-lifecycle (1, poll interval), adapter-suite-lifecycle (1, poll interval), and the poll interval inside codex-arm's first case.

## Screen

Screen by Turns on this exact code tree: tests/integration/session-lifecycle.test.ts, tests/e2e/session-management-e2e.test.ts, tests/integration/codex-arm-self-destruct-real-tmux.test.ts, tests/integration/reaper-live-tool-shell-real-tmux.test.ts, tests/e2e/resume-follows-account-dead-pane-e2e.test.ts, tests/e2e/lifecycle.test.ts, lint and tsc.

## Second-pass review

**Reviewer:** echo-machine-stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 849e5f4e-74db-456f-8ae7-aec1e9b6fecb, harm-only, one round: "I reviewed the full diff and the tree's waitFor/loadScale implementation. The helper supports async predicates and stretches deadlines with the existing load scale; the replacements wait on the state immediately asserted, preserve assertions, and add no product-code changes. The negative wait is lengthened under load. I found no introduced harm."
