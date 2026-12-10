# Side-effects review for release-fragment admission

**Change class:** Change class: correction — corrects: observed: Local Verify ran a full for a source change missing its release fragment — surface: Local Verify admission

The verifier screens source PRs for a release-note fragment before dispatch. The PR view confirms the head and target branch after reading additional file pages. The proposed repair binds refusal cleanup to the waiter or unreserved queue entry observed before those reads. The GitHub release-fragment check and the protected landing path retain their existing authority.

## Decisions and side effects

- **Over-block.** A refused request can leave a legacy waiter without identity on the list. A later offer can attach verified identity, and the existing expiry and normal removal rules still apply. A source PR without an eligible fragment still receives the same refusal.
- **Under-block.** A delayed refusal can leave newer or refreshed queue work in place. That work retains the eligibility decision and verification identity of its own admission. An already reserved or running attempt continues under the existing verifier rules. An unreadable view at restore can retain a prior saved entry, and the operator can reinsert previously held work. These carried-entry paths do not gain a new fragment revalidation here.
- **Ownership and evidence.** The PR file reader supplies the fragment evidence. The coordinator applies it to its own admission state. The record generation and queue entry comparison are deterministic identity checks.
- **Concurrent requests.** The latest overlapping request can alter admission. A superseded positive request returns the existing retryable unreadable response, even if the newer request later cannot complete its read. A stale refusal can return its classification without removing the newer request’s work. Explicit hold or placement supersedes prior admission reads. Replacing a queue entry or refreshing its base invalidates an old cleanup snapshot, even on the same head and target branch.
- **Persistence and external surface.** Optional head, execution base and target branch metadata travels with a local or held waiter on the coordinator. Legacy and malformed identities remain unknown. Older readers can ignore the optional data. Results and HTTP response codes follow the current Local Verify paths.
- **Rollback.** Revert the repair and deploy through the guarded path. Existing queue and waiter records remain readable. To stop the fragment admission rule itself, revert the preflight change. Verification, hosted checks and landing authority continue through their existing paths.

## Second-pass review

**Reviewer:** Independent Codex reviewer for ACT-012

Concur with the review of source head `7c8afe9ec0776a539855982f05e73895b82d2260` and patch SHA-256 `e38c663f8de5e3979a5bc483c7601ffe0fdc1144dffce45889a4f4ad9535aeb4`, yielding source-relative tree `b512504d13923e09f4c56b4cc9f783b6ea24dff4`. The review covers all five source files, seven test files, and the release and side-effects documents in the proposed PR. The reviewer verified superseded positive and negative paths, admission replacement and refresh, both mixed completion orders, and the documented carried-entry limits. This was a static review.
