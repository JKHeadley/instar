# Side-Effects Review — tests reach only this machine

**Version / slug:** `test-fetch-loopback-guard`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (43a651dd)

## Summary of the change

Spec: docs/specs/test-fetch-loopback-guard.md (CMT-2873, following the CMT-2829 offender scan). `tests/vitest-setup.ts` wraps `globalThis.fetch` so any fetch to a host other than loopback rejects before sending, naming the host; `INSTAR_TEST_ALLOW_NETWORK=1` opts a deliberate live test out. `tests/unit/test-setup-network-guard.test.ts` proves the rule. `tests/unit/feedback-routes.test.ts` answers webhook fetches offline for the whole file. Tests only; no src.

## Decision-point inventory

One test-setup rule: is this fetch's host loopback.

## 1. Over-block

Tests that still reach outside will fail on the full run with the host named. That is intended: the list is CMT-2873's stub list. A test that must stay live opts out with one setting.

## 2. Under-block

Redirects: every hop is checked before it is requested, unless a test sets its own redirect mode (then it handles redirects itself, as the test chose). Only fetch is guarded, not node:http/https; the CMT-2829 offenders were fetch callers. A test that reaches its own machine through a non-loopback interface address is refused, and shows on the full run.

## 3. Level-of-abstraction fit

The shared vitest setup, which every test file already loads.

## 4. Signal vs authority compliance

Not applicable: test harness only.

## 4b. Judgment-point check

No LLM judgment. A deterministic host check.

## 5. Interactions

A test's own fetch stub replaces the wrapper, as before. A stub that forwards unknown URLs to its saved fetch reaches the guard.

## 6. External surfaces

None. Nothing ships to agents.

## 7. Multi-machine posture

Every machine that runs the suite gets the same rule.

## 8. Rollback cost

Revert the commit.

## Screen

Turns screen mnetg4 on e497b117 (Mini, 12:05 PT): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (664/664, tsc 0, lint 0). The proof of the class is the full run on the shared line, whose red list is the CMT-2873 stub list.

## Class-Closure Declaration

The class is "a test sends a real request off the machine". This closes it for fetch at the shared setup, for every current and future test file. Remaining member: node:http/https callers, none known from the CMT-2829 scan.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 43a651dd, harm-only, one round: "CONCUR. The redirect loop carries a Headers copy and removes Authorization, Cookie, and Proxy-Authorization whenever the origin changes, including a different loopback port. The regression test checks those credentials are absent at the second port while X-Keep remains. I found no remaining named harm in this patch."
