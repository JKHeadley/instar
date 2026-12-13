---
audit: local-ci-test-parity-2026-12-13
target-pattern: Differences in tracked Vitest file selection between local commands, Local Verify and the hosted CI workflow
search-surface: package scripts, workflow events and commands, Vitest configurations, verifier inventory and tracked paths
standing-guard: tests/unit/test-lanes-config.test.ts
blind-spot-class: assumed-test-selection-from-job-names
standard-response-kind: no-change
standard-response-ref: docs/STANDARDS-REGISTRY.md
standard-response-article-id: iterative-audit-to-convergence
standard-response-article: Iterative Audit to Convergence
standard-response-rationale: The existing article already requires a second independent sweep. Recomputing coverage from tracked paths and checking event conditions applies that rule to the selection problem.
converged: "2026-12-13T16:05:44.178Z"
rounds: "3"
standard-response-digest: "5505039f748ca3861ec2d399966503a57b5080138e073a3d87b7f31683b37c47"
meta-artifact-at: "2026-12-13T16:05:44.178Z"
meta-artifact-digest: "675a2859c125d66354c065b45341b1e4b3eacbf569f6d2d89a2f49c41bd70d0a"
---

# Local and hosted test selection on December 13, 2026

## Meta-insight

How it arose: The default command changed its scope while a hosted job retained a unit label for a configuration that also selects integration and end-to-end files.
Why prior controls missed it: The lane guard checks the three local include lists. A check of those lists alone cannot detect hosted event conditions, overlapping jobs or the effect of directory exclusions.

## Round 1

Search angles included the package scripts, the event and job conditions in all workflow files, configured globs expanded against the Git tree with Node path.matchesGlob, and the independent inventory contract in src/localVerify/inventory.ts. Surface delta included the native packaging check, the release workflows and the contract suite.

At 33eff130652d4844f29de22c0acb6914fa9dca24, the three local lanes select 4,714 unit and real-world files, 1,125 integration files and 787 end-to-end files. Their disjoint union matches all 6,626 required Local Verify paths. The tracked inventory has 6,641 TypeScript test paths. The remaining 15 are thirteen fixtures, one example and one credential-dependent contract. The separate Node release test uses a different runner. These are source selection counts. They establish neither execution nor passing results, and say nothing about skipped cases.

| Location | Behavior | Bucket | Disposition |
|---|---|---|---|
| package.json:23–32 and vitest.config.ts:24–29 | The default command selects 4,714 files. The full command adds 1,912. The August measurement and the comment at vitest.push.config.ts:9 describe an older default. | Entry point | accepted: Keep the disjoint local lanes. Use the full command for parity as specified by the lane guard. This report supersedes the old default-command claim. |
| .github/workflows/ci.yml:463,511,542 | The heavy jobs skip pull requests and reviews. Native desktop coverage includes one focused macOS test at line 186. | Event boundary | accepted: The workflow assigns pull request coverage to Local Verify. A skipped hosted job supplies no pass evidence. |
| vitest.push.config.ts:22–234,252–253 | All 92 exclusions match. The three Threadline directory patterns remove 100 unit, 46 integration and 49 end-to-end files. The 89 individual exclusions add 32, 30 and 27 respectively. | Hosted omission | accepted: Keep the documented post-merge quarantine separate from merge authority. Full local verification includes all 284 paths. No evidence here supports changing any individual quarantine. |
| vitest.push.config.ts:252 and vitest.config.ts:29 | The push includes omit tests/real-world-state/externalized-config-boot.test.ts. Together with 132 unit exclusions, this leaves 133 paths outside the regular hosted union. | Hosted coverage | accepted: The required full verifier covers the scenario. Do not use hosted checks as a substitute for its result or claim equivalent platform coverage. |
| .github/workflows/ci.yml:469–489,527,562 | Four shards per Node version select 6,341 paths. The two dedicated Node 20 jobs recover 152 excluded paths and overlap the shards on 1,049 integration and 711 end-to-end files. | Overlap | accepted: Keep separate configuration coverage. The shard matrix uses Node 20 and 22. The 1,760 overlapping paths are selected three times across those job families before any packaging checks. No timing saving is inferred. |
| .github/workflows/ci.yml:574–597 and .github/workflows/publish-threadline-core.yml:9–14,49 | The conditional Slack contract and package-specific compatibility run do not supply general push coverage. | Conditional scope | accepted: Neither applies to every main push. Count them only for their specific triggers. |

New findings this round: 6

## Round 2

Search angles used an independent Git index listing, explicit directory membership, literal exclusion lines and prefix matching for directory globs. I read all workflow command lines again. Surface delta added the dedicated messaging check and the two repository readers of the exclusion array. Round 1 above uses the corrected numbers.

| Location | Behavior | Bucket | Disposition |
|---|---|---|---|
| vitest.push.config.ts:168,234 | The first audit probe treated a bracket in a comment as the end of the array and missed 41 exclusions. | Measurement | fixed: The corrected probe strips comments first. The second counter reads individual lines through the actual closing delimiter. Both agree on every path. |
| .github/workflows/ux-impact-pr-gate.yml:107 | A separate pull request workflow requests the messaging end-to-end test. | Event boundary | accepted: This narrow check complements the full local run. It adds no paths to the regular push union. |

New findings this round: 2

## Round 3

Search angles used Git glob pathspecs for every include and exclusion, verified the union against the verifier inventory, and rechecked package commands and workflow triggers. Surface delta was zero. The three methods agreed path for path after correction. The regular hosted union has 6,493 paths. The two full local inventories have 6,626 each.

For repeatability, sort unique repository-relative paths in byte order, one per line with a final newline. SHA-256 of the local paths missing from the regular hosted union is 40002afb7fad906d57d4ad617b98de29a7bc8f0ce884247c8574caa3e8aca5db. For the intersection of the shards with the dedicated integration and end-to-end jobs it is 6c17bb19c536fd6d00254776cd25b84ccfa5b31aabd54da240a6dda0531d4f3b.

The local lane guard pins the three include lists and the full command. The verifier rejects missing and duplicate files in src/localVerify/laneReport.ts:541–553. The periodic audit must still compare hosting rules and expand directory exclusions. The parked-test checker at scripts/recheck-parked-tests.mjs:126–132 reports globs separately.

| Location | Behavior | Bucket | Disposition |
|---|---|---|---|

New findings this round: 0
