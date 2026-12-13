# Side-Effects Review — The Slack permission pipeline test answers Slack's Web API locally

**Version / slug:** `slack-pipeline-local-api-edge`
**Date:** `2026-12-13`
**Author:** `echo`
**Second-pass reviewer:** see the Second-pass review section
**Change class:** no-behaviour-change — test fixture only: tests/integration/slack-permission-pipeline.test.ts answers the adapter's Slack Web API calls locally instead of sending them to slack.com, no shipped file changes

This is a Tier 1 change: one test file, reversible by a revert. No file under `src/` changes.

## Summary of the change

`tests/integration/slack-permission-pipeline.test.ts` drives scenario messages through `SlackAdapter._handleMessage` to prove the permission path and its audit entries. The adapter it builds has a real `SlackApiClient` with the fake token `xoxb-test`. For every message, `_handleMessage` awaits `getUserInfo`, which calls `users.info` on slack.com (src/messaging/slack/SlackAdapter.ts, the "Resolve user name" step), and then fires reaction calls without waiting. So each test made real network calls to Slack with a token Slack refuses; the name lookup fails and the id stands in, which is what the test already relied on.

The test now replaces the adapter's `apiClient.call` with a local answer, the same seam `tests/integration/slack-boot-late-connect.test.ts` and `tests/e2e/slack-boot-late-connect-alive.test.ts` use: `users.info` returns the id as the name, every other method returns `ok: true`. The permission observer, gate, classifier, ledger and `_handleMessage` itself are unchanged and real.

## Decision-point inventory

None added. The test's assertions are unchanged.

## 1. Over-block

None.

## 2. Under-block

The name lookup now succeeds with the id as the name instead of failing and falling back to the id, so the sender name is the same string either way. No assertion reads it. The failure branch of the name lookup is not what this file tests; its once-an-hour log is unchanged in src.

## 3. Level-of-abstraction fit

The stub sits at the network edge (the API client), so everything this file exists to prove runs as before.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: test fixture only; no signal or authority changes.

## 4b. Judgment-point check

None added.

## 5. Interactions

None outside this file.

## 6. External surfaces

The test no longer contacts slack.com.

## 7. Multi-machine posture

Identical on every machine; the file no longer depends on a machine's network path to Slack.

## 8. Rollback cost

Revert the commit.

## Evidence

Studio run 9e1a4e7d (main 62c15b6d, 13 Dec 00:13 PST): this file took 119.3 s for 5 tests, the fourth slowest integration file. That the time is the Slack network calls is inferred from source, not measured. The before-and-after focused pair on the Laptop (screens 940 base and 941 this change, 13 Dec, both green, all 5 tests) did not reproduce the slow file: the baseline took 1.8 s there, so no saving is claimed. The change rides as a test that no longer calls slack.com with a fake token.

## Seen before

Searched: slack-permission-pipeline slow | apiClient.call stub in Slack tests (origin/main tests, 2026-12-13)
Found: 2026-12-13 the slow-file plan lists this file at 119.3 s; tests/integration/slack-boot-late-connect.test.ts already stubs the same apiClient seam
Differs: this file kept the real client, so its messages went to slack.com.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 07:04 PT: CONCUR for screening on tree 2dd4f73e over 5be3008f: the Slack stub is confined to the Web API edge, and the real permission path with both its refusal and allow assertions remains.
