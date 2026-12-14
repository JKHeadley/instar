# Side-Effects Review — Check the standards registry offline

**Version / slug:** `offline-standards-coverage`

**Change class:** no-behaviour-change — only two unit cases use a local measurement input

## What changes

The two checkout cases read the same registry as before. They pass the checkout explicitly as the test baseline and require the Root. The report must identify a fixture with no protected main revision. The child has a 90 second timeout.

## Decision-point inventory

No production decision changes. The coverage command still obtains protected main from the canonical server outside fixture mode. The test keeps every parser, ratio, population, title and audit expectation.

## 1. Over-block

A machine that needs more than 90 seconds for the local report will fail this test. The report ran locally with all 111 articles and no measurement errors.

## 2. Under-block

These cases cannot establish trust in the server or detect differences between revisions. Fixture mode skips the direction assessment. Neither case asserted it. The independent baseline cases C3a through C3c still check removed rules, emptied files and hollow additions. Production checks keep their own inputs.

## 3. Level-of-abstraction fit

The existing test interface controls the input to the real command. No new production option or network fallback is needed.

## 4. Signal vs authority compliance

The fixture report is test evidence only. As described in docs/signal-vs-authority.md, it grants no authority to accept a candidate.

## 5. Interactions

Both cases parse fresh objects from the same output. Explicit paths override ambient fixture settings. No change to test discovery, retry rules or production verification.

## 6. External surfaces

These two cases no longer request the advertised main revision from GitHub. Other commands retain their normal behavior.

## 7. Multi-machine posture

Each machine uses the registry in its own checkout. Verify the whole test file and the group of ratchets on the screen machine. The full suite still runs on the verification machine.

## 8. Rollback cost

Revert the test and its records. No machine or stored data needs repair.

## Seen before

Searched: standards-coverage-ratchet | readLiveRegistryReport | protected main unavailable | resolveProtectedMeasurementSnapshot
Found: 2026-12-11, #4603 shared the report across both tests. On 2026-12-14 both failed in #4708 when protected main was unavailable and passed on separate retries.
Differs: Sharing the result still depended on GitHub. Both cases now require the existing local fixture input.

## Self-action

unbounded-self-action: n/a. One bounded child supplies both cases. No new retry.

## Second-pass review

**Reviewer:** Increasing Throughput (non-author), 14 Dec 08:35 PT, CONCUR on 8cc5e126484e6a6ba091f8ad18c94a89c01e214b on 3f808b20. The exact patch cfb27c48 keeps both cases’ assertions, the real registry and Root requirement, and explicitly checks fixture provenance with no protected main SHA. Same-root comparisons cannot prove cross-tree drift or direction. C3a–c keep distinct inputs and the production CLI stays unchanged. Static review only.
