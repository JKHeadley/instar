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

## 9. Rebuild after group B's red run (2026-12-09)
Group B (#4502) went red on the Studio with this guard in it: 175 integration, 6 e2e and 1 unit file. Three causes, each fixed here, each a test-only change:
- The conversation-graph test helper binds peers to this machine's own LAN address; the guard counted only 127.0.0.0/8, ::1 and localhost as local and refused them (`graph-peer-unavailable`). This machine's own interface addresses (os.networkInterfaces) now count as local: a request to them never leaves the machine.
- `fetch('data:,')` in tests/unit/http1GlobalFetch.test.ts was refused because the host check read the empty host of a data: URL. Only http: and https: URLs are checked now.
- tests/e2e/telegraph-publish.test.ts publishes to the real Telegraph on purpose. It now opts out of the guard for its own duration (INSTAR_TEST_ALLOW_NETWORK=1, restored after), so it behaves exactly as it did before the guard.
Two new cases in tests/unit/test-setup-network-guard.test.ts cover the data: URL and a server on this machine's own address.

## Class-Closure Declaration

The class is "a test sends a real request off the machine". This closes it for fetch at the shared setup, for every current and future test file. Remaining member: node:http/https callers, none known from the CMT-2829 scan.

## Screen

Turns screen run-439 on 7d8bb9ae (Mini, which has a LAN interface; 9 Dec 21:31 PT): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0. It covered the guard test, http1GlobalFetch, feedback-routes, both conversation-graph integration files, conversation-graph-surface-alive and telegraph-publish e2e. Earlier screen mnetg4 on e497b117 (Mini, 12:05 PT) was also green. The proof of the class is the full run on the shared line.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message f93efb00, harm-only, one round: "CONCUR — I found no named real harm. The non-loopback allowance matches this machine’s interface addresses for local test servers; data: has no external host. The Telegraph opt-out is restored in afterAll and is confined to the intentionally live test file."
