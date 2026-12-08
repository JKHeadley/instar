# Train bun8 independent review

Bundle stacked on carrier #4415 (head 7dcd8d9d756c1bcd5a804bb72e636b382f977695) over main d68d1ae15a7114e456869747b1a021e04768bb74. Members, in order: #4409 2726bb39, #4410 d94b68b1, #4407 cfbf7c0a, #4408 583d7a29, #4405 cbc4d1e3, #4400 81927fc2, #4416 815a500f. The squash-credit commit 261dd37c was removed after the independent reviewer withheld concurrence: it compares a commit id with a tree id, so the credit never applies. Members head d937b8584c027fc0defe8bcb0c78da0201d9825e, tree 5a70d02c113db219f0d0dd43ca607d659890ec97.

## Side effects and authority

Over main, the installed harness classifier flags four paths in this stack. Two were reviewed in #4415 and are unchanged here: docs/design/rule-ids.lock.json and tests/setup/build-dist.globalSetup.ts. Two are new, both from #4405 (green pull request hold failure detail): src/monitoring/GreenPrAutoMerger.ts and src/monitoring/greenPrAutomergeWiring.ts. This commit adds only this record, its plain-words summary and the trace; no flagged path changes after it.

## Verification and rollback

Mini screen of the bundle with the rule suite, twin readers and byte readers, then the signed full after #4415. A red member leaves the bundle, and the bundle is recomposed and re-reviewed.

## Second-pass review

**Reviewer:** Independent Codex carrier reviewer (/root/carrier_review)

Verdict: Concur, bound to members head d937b8584c027fc0defe8bcb0c78da0201d9825e / tree 5a70d02c113db219f0d0dd43ca607d659890ec97 (Pipeline 63e466ac, /root/carrier_review, bun8b d937b858 / 5a70d02c / base d68d1ae1, bundle a3af7038, 2026-12-07 19:23 PT). The reviewer authored none of the members.
