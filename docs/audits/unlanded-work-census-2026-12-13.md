---
audit: unlanded-work-census-2026-12-13
target-pattern: Registered Echo worktree tips with branch-side file changes still different from main and no matching open pull request.
search-surface: Studio Echo repository worktrees under .worktrees, Git commit and tree objects, and open pull requests in JKHeadley/instar.
exemption: external-system — Local checkout registrations and live GitHub pull request heads are unavailable to a clean CI checkout. The required audit register tracks recurrence.
blind-spot-class: branch-history-content-confusion
standard-response-kind: no-change
standard-response-ref: docs/STANDARDS-REGISTRY.md
standard-response-article-id: iterative-audit-to-convergence
standard-response-article: Iterative Audit to Convergence
standard-response-rationale: The standard already requires independent search angles and another full pass. Comparing branch history alone missed alternate landing paths. Rechecking file objects and pull request identities implements the existing rule.
converged: "2026-12-13T16:25:01.008Z"
rounds: "3"
standard-response-digest: "5505039f748ca3861ec2d399966503a57b5080138e073a3d87b7f31683b37c47"
meta-artifact-at: "2026-12-13T16:25:01.008Z"
meta-artifact-digest: "fa5e8310e78f450a6e070df0e6a8d20e0a5b0972cc185d229438043dd5cce7bb"
---

# Unlanded work census for 13 December 2026

## What the census found

**95 of 322 registered checkouts need a disposition check.** They represent 93 distinct commits. All 95 have at least one source or test path whose state differs from main. These numbers measure differences still visible at those tips. A later edit or a squash merge can leave a difference even when the capability has shipped. This census cannot tell how many features are missing.

The 13 December sample used main `355586ddd4ff` and the Studio Echo repository's Git registrations under `.worktrees/` at 08:20–08:24 Pacific. The final two passes agreed on all 322 records, covering 240 named branches and 82 detached checkouts. One registration marked prunable was already in main's history. Git metadata gave 225 distinct tips. The 105 registrations outside this directory, changes in working files and staged but uncommitted changes are outside the committed-tip census. The August report remains available in [the original census](unlanded-work-census.md).

| First applicable disposition | Checkouts |
|---|---:|
| Tip is an ancestor of main | 178 |
| Branch-side paths already match main | 2 |
| Exact tip appears on an open pull request | 30 |
| Exact tip merged into main through a pull request | 13 |
| Only text or documentation paths differ | 4 |
| At least one branch at this tip matches an open request at another revision | 10 |
| Exact tip appears on a closed, unmerged request | 7 |
| Multiple common bases leave attribution uncertain and no exact review covers the tip | 4 |
| Other differences without an exact review match | 74 |
| **Total** | **322** |

The last four groups make up the 95 candidates. Eighteen have detached heads, including 16 in round one and W201 and W223 in round two. Count each candidate tip once when triaging. Two tips each occur twice. The ledger records a checkout's position in the first inventory as W followed by its sequence number, and the abbreviated commit identifies its Git object. The private inventory links each number to its worktree and changed paths.

## How to reproduce the comparison

1. Pin main. Filter the zero-delimited output of `git worktree list --porcelain -z` to the census directory. Keep detached and locked registrations. Use the recorded HEAD, never the directory name, to identify a revision.
2. Compute every merge base. For each path changed from a base to the tip, compare the tip's object ID and mode with main. Include removed paths and both sides of renames. With multiple bases, use the union of changed paths as an upper bound.
3. Independently intersect the branch-side paths with the main-to-tip raw diff. Treat only .md, .mdx, .rst and .txt as text-only extensions. Match open requests by exact head across the repository and merged requests by exact head and main destination. When a branch matches an open request at a different revision, group all checkouts of that commit together. The branch match is a clue only.
4. Preserve the candidates. Check the existing review or implementation before proposing a new pull request or retiring a checkout. The census grants no deletion authority.

## Meta-insight

How it arose: Squash merges change commit identity. A branch can still appear ahead after its files have reached main, and a later edit can also change those files again.
Why prior controls missed it: The August census used a nonempty branch diff as a proxy for missing work. Its correction separated documentation and identical files, but the original headline survived beside the correction.

## Scope and decisions

Use the registered worktrees in the original Studio census directory. Separate ancestry, identical path states, documentation, open review and residual differences. Keep ambiguous work intact. This is an inventory, with no deletion, merge or abandonment decision. Stop only after a fresh assessment of the population adds no findings.

## Round 1

Search angles included Git registration identity, all merge bases, raw branch-side changes, object and mode comparison against main, exact pull request heads and branch-name mismatches. Surface delta established the first inventory with 196 open pull requests and the latest 1,000 closed requests. Preserve every residual difference for review. Treat the six tips with multiple bases as ambiguous until independently compared.
| Location | Behavior | Bucket | Disposition |
|---|---|---|---|
| W006 at `8d847805b4ef` | Branch, 17 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W007 at `ddb4e73c4c47` | Branch, 58 differing paths #3767 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W008 at `4f836ad7d413` | Branch, 5 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W009 at `361b3628ad0f` | Branch, 166 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W012 at `509e537a387e` | Branch, 38 differing paths #3833 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W017 at `fb25191e5ebb` | Branch, 18 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W018 at `e2c9a20298ba` | Branch, 9 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W021 at `bd405eb5cc8e` | Detached, 12 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W022 at `8c23bae18c67` | Detached, 24 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W024 at `c66343c83e80` | Detached, 7 differing paths #4488 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W029 at `9f30e92a81fc` | Branch, 6 differing paths #4367 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W035 at `ada56591a8a7` | Branch, 38 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W042 at `fb9de142a85a` | Branch, 20 differing paths #3908 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W047 at `a758ba032a0f` | Branch, 108 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W053 at `01b821cd9146` | Detached, 14 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W060 at `53ad9b5b724b` | Branch, 8 differing paths #3937 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W061 at `01edd54d2e7e` | Branch, 23 differing paths #3388 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W063 at `7ce23ef42cc8` | Branch, 12 differing paths #4424 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W066 at `a2b831165172` | Branch, 15 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W072 at `129c9ba9f222` | Branch, 8 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W073 at `9ffd0fa1dde7` | Branch, 8 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W075 at `9aa039d74c86` | Detached, 9 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W076 at `256ad39d59d8` | Detached, 3 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W079 at `de557eee6272` | Branch, 2 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W084 at `748b9b484b41` | Branch, 10 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W085 at `a89f8a104020` | Branch, 1 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W086 at `f1ac8d670d2b` | Branch, 24 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W087 at `00a8382b9d7a` | Branch, 12 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W090 at `687f940db7f6` | Branch, 3 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W093 at `191511c63fcb` | Branch, 19 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W096 at `d60bb359f1d9` | Branch, 7 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W097 at `ae59ed05c035` | Branch, 55 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W101 at `bb8e16c31166` | Branch, 12 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W102 at `71ab40b8ec66` | Branch, 16 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W103 at `cd9ce437ba38` | Branch, 257 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W107 at `efb47329c8c9` | Branch, 2 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W114 at `9435b55c81ae` | Branch, 30 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W117 at `b93fef0fe73c` | Branch, 10 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W120 at `195730dc875c` | Detached, 17 differing paths #4656 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W123 at `ec356cd344ab` | Detached, 2 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W128 at `6e2ccead6623` | Branch, 71 differing paths #3428 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W130 at `b9481cd38692` | Branch, 4 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W132 at `876b91435ad2` | Branch, 19 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W133 at `3324d7862053` | Branch, 40 differing paths. Its name matches #3634 at another revision. | branch mismatch | accepted:Preserve this tip for a single comparison with #3634 together with W235. |
| W134 at `c03300bed7d3` | Branch, 3 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W141 at `1033b45f32ab` | Branch, 22 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W142 at `f4180ed0efd3` | Branch, 81 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W153 at `236ba8d60754` | Branch, 7 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W165 at `928a6c383270` | Detached, 2 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W172 at `66c97958b9d0` | Detached, 7 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W177 at `8ca492fc6ce7` | Branch, 19 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W178 at `e1b4d25767d8` | Branch, 41 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W179 at `c4e8073b6352` | Branch, 24 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W180 at `a77f7834e7c0` | Branch, 109 differing paths #3786 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W181 at `0a3cb9c490c6` | Detached, 12 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W182 at `6b9de03dfca3` | Branch, 6 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W184 at `351cbaa8c4b2` | Detached, 59 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W185 at `a96f5740aeb7` | Branch, 7 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W192 at `f7d427850ea1` | Branch, 65 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W193 at `764e24e9c68b` | Branch, 66 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W194 at `5365deed16bd` | Branch, 36 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W195 at `7ca402b5cbae` | Branch, 39 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W198 at `125dddb40903` | Branch, 14 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W199 at `45f4e5ebc5f0` | Branch, 6 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W200 at `0c71239d472a` | Branch, 13 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W206 at `dbcbf2ddb26d` | Branch, 32 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W212 at `5e724f46e502` | Branch, 15 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W213 at `5a11fb4d61a0` | Branch, 22 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W214 at `ef22e9e298f4` | Branch, 115 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W216 at `b074e9e07353` | Branch, 70 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W219 at `2c2e75347b9d` | Detached, 4 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W234 at `550d21acb6da` | Branch, 28 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W235 at `3324d7862053` | Branch, 40 differing paths. W133 shares this tip and supplies the link to #3634. | branch mismatch | accepted:Count this checkout separately but review the shared commit once with W133. |
| W236 at `03c15a5604d7` | Branch, 40 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W238 at `5c62955083f2` | Branch, 16 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W257 at `7ac4b222d665` | Branch, 20 differing paths #4188 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W260 at `33b5def861ee` | Branch, 7 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W272 at `bd4d026e6f31` | Branch, 23 differing paths #3673 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W279 at `ebb12704bdee` | Detached, 17 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W280 at `287593eb3372` | Detached, 39 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W281 at `834e538efa4c` | Branch, 36 differing paths #3976 | branch mismatch | accepted:The review points to another revision. Preserve this tip separately to avoid losing local differences. |
| W290 at `701516f74e5a` | Detached, 7 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W291 at `246b1229cbf4` | Branch, 20 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W292 at `6fac1a4e912c` | Branch, 5 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W294 at `a1fb46b9ffbf` | Branch, 28 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W300 at `a1fb46b9ffbf` | Branch, 28 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W302 at `f12838c5dbe5` | Branch, 48 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W306 at `45b8ecbab3fe` | Branch, 18 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W313 at `be8bc15f3b30` | Branch, 11 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |
| W317 at `f9660dab404a` | Branch, 5 differing paths #4593 | closed tip | accepted:The linked request was closed. Preserve the tip because closure does not establish that the change was unwanted. |
| W318 at `aa1480128f27` | Branch, 1 differing paths | unmatched | accepted:Keep this checkout because no exact review head establishes the disposition of its changes. |

New findings this round: 91

## Round 2

Search angles included a new registration list and open request query, a second diff from main to each tip intersected with paths changed since its base, and every common base for ambiguous histories. Surface delta expanded closed review history to 4,335 records and extended content comparison to the six multi-base checkouts. The previous 196 open requests became 195. That change did not add a candidate.

| Location | Behavior | Bucket | Disposition |
|---|---|---|---|
| W126 at `76ef81bce698` | Branch, 136 paths differ after checking every base | open review | accepted:An open review already covers this exact tip. |
| W197 at `272dbf680fc4` | Branch, 249 paths differ after checking every base | multiple bases | accepted:The union is an upper bound. Keep the checkout because multiple bases prevent precise attribution. |
| W201 at `568b39d1a0e2` | Detached, 79 paths differ after checking every base | multiple bases | accepted:The union is an upper bound. Keep the checkout because multiple bases prevent precise attribution. |
| W223 at `34fa40040860` | Detached, 13 paths differ after checking every base | multiple bases | accepted:The union is an upper bound. Keep the checkout because multiple bases prevent precise attribution. |
| W231 at `4df8194a577b` | Branch, 940 paths differ after checking every base | open review | accepted:An open review already covers this exact tip. |
| W232 at `9df727cfc6e6` | Branch, 343 paths differ after checking every base | multiple bases | accepted:The union is an upper bound. Keep the checkout because multiple bases prevent precise attribution. |

New findings this round: 6
## Round 3

Search angles repeated the Git inventory, exact open head lookup and object comparison, checking modes separately and reconciling every checkout against the independent diff intersection. Surface delta was zero. The same 195 open requests and the complete closed history snapshot were used for classification. No checkout changed classification or path set. The ledger covers 91 candidates in the first round and six multi-base decisions in the second, including two already under review. No data was discarded.

New findings this round: 0
