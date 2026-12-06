# Side-Effects Review — the registered GitHub commit comparison is a read

**Version / slug:** `github-compare-commits-read`
**Date:** `2026-12-04`
**Author:** `echo (echo-needs-you-only-real-asks)`
**Second-pass reviewer:** `fresh reviewer subagent (gate change)`
**Change class:** `Change class: correction — corrects: CMT-2704 — surface: a read-only GitHub commit comparison no longer becomes an owner approval card on the Needs-you list`

## Summary of the change

`mcp__codex_apps__github__compare_commits` (and its flattened spelling `mcp__codex_apps__github_compare_commits`) takes a repository, a base and a head and returns comparison metadata and per-file stats. Its verb `compare` is not in the read vocabulary, so the unknown-action rule classified it `codex_apps.modify`. On 3 Dec 18:21 UTC that produced two device one-action owner cards (tr-fcaa516cc9a1-9TQHY3, tr-a9e531d9f16f-0ZWR02) for a read, which sat on the owner's Needs-you list and filled the approval queue until they were withdrawn on 4 Dec. Identity and Security ruled (message 0d0e3f1b, 4 Dec 09:52 PST): classify that exact codex_apps GitHub action as a read where the action becomes an effect, mirror the canonical name in the installed hook, keep generic compare/diff verbs and lookalikes on the unknown-action path, and leave `computeRiskLevel` alone. Its scope corrections (message 50cca18c, 09:59): enroll no grant route, so same-level grant proof for `codex_apps.read` stays unchanged, and match only the two registered full tool-name spellings, before namespace flattening, on both hook and server.

Files: `src/data/effect-kinds.ts` (a new `EXACT_READ_TOOL_NAMES`, a frozen array of the two full names, consulted in `deriveEffect` after the sign-in check and before the table and verb rules; it is deliberately not an `EFFECT_ENTRIES` row), `src/core/PostUpdateMigrator.ts` (the external-operation-gate hook template: imports `EXACT_READ_TOOL_NAMES` and writes it into the generated hook as `exactReadToolNames`, checked first in the mutability chain, before the delete, write and read-verb tests, the same precedence as `deriveEffect`; one source for the list and its order), and tests in `tests/unit/connector-read-effects.test.ts` and `tests/unit/connector-read-hook-migration.test.ts`.

## Decision-point inventory

- Server: `deriveEffect` → `decideAdmission`. An exact read name gives `{ verdict: 'not-gated', why: 'read' }`, so no one-action card is proposed. Changed for this one action only.
- Hook: the local mutability label sent to `/operations/evaluate` and used for the offline fallback. Changed for this one action only, so the hook and the server agree.

## 1. Over-block

None added. The change removes an over-block: a read that asked the owner.

## 2. Under-block

The risk is a lookalike reaching `read`. Matching is on the full tool name before namespace joining, so `github_compare_commits_and_merge`, `github_compare`, `github__diff_commits`, a bare `compare_commits`, the split `github__compare__commits` / `github_compare__commits`, and the same action on another service (`other_engine`) all stay `modify` and still ask. The tests cover each. The comparison itself cannot write: the connector's registered contract is repository/base/head in, metadata out. A read of a private repository the connector can see was already possible through `get_pr_diff`/`fetch_*` reads, so no new data reach is opened.

## 3. Level-of-abstraction fit

Right layer, as ruled: `deriveEffect` is where an action becomes an effect; the risk function already handles the read enum. The hook keeps an exact mirror only because it labels mutability before the server answers.

## 4. Signal vs authority compliance

No new authority. An exact read name narrows what is asked; it adds no blocking logic. Per `docs/signal-vs-authority.md`, the gate stays the single authority.

## 4b. Judgment-point check

The judgment (is this action a read?) was made by the owning session, Identity and Security, on the verified connector contract. The code encodes that one ruling.

## 5. Interactions

- The names are kept out of `EFFECT_ENTRIES` on purpose. `requiresOwnerProofForSameLevelGrant` and `standingGrantRepositories` read only that table, so no grant route is enrolled: re-setting `codex_apps.read` to its existing level needs no new owner proof, and Threadline and GitHub mutation proof is unchanged. A test pins all three.
- `readToolNames('codex_apps')` reads the table and so does not list these names; the legacy fallback file is written with `readToolNames: []` anyway. When the server cannot be reached, the hook still fails closed for this read on an imported machine, as it does for other connector reads, unless every `codex_apps` write, modify and delete kind on that machine is still legacy, where the exact names exit locally without consulting the server (reachable or not) like any other read, and offline a legacy-kind lookalike also passes. Unchanged behaviour; both cases are pinned by tests.
- `matched` stays false for these names, so the PR-create legacy path and any matched-entry logic are untouched. Admission returns `not-gated` for any read before it consults grants.

## 6. External surfaces

The owner stops getting approval cards for this read. Agents can compare commits without waiting. Nothing else visible changes.

## 6b. Operator-surface quality

The surface change is the absence of a false card on the Needs-you list and the approval queue. No new screen.

## 6c. Delight the user

One fewer pointless phone approval; the approval queue is not filled by reads, so real asks are not refused for capacity.

## 7. Multi-machine posture

Machine-local by design: the exact-name set ships in the build and the hook is regenerated on each machine by the update migration (built-in hooks are always overwritten). Every machine on the same build classifies identically.

## 8. Rollback cost

Revert the commit and release: the name set and the hook branch disappear, and the action goes back to asking. No data or state migration. Cards withdrawn earlier stay withdrawn, with their history.

## Conclusion

A two-line correction that encodes a security owner's ruling for one exact read, with tests on both sides of the boundary.

## Second-pass review (if required)

**Reviewer:** fresh general-purpose reviewer subagent (2026-12-04 09:58 PST), read-only, given the code and the ruling, not this review's conclusions.
**First read: concern.** The code was correct, but the artifact did not name the same-level owner-proof interaction for `codex_apps.read`, and the hook test only checked agreement with `deriveEffect` (it would pass if both source changes were removed). Both are now addressed: section 5 names the interaction, and the hook test asserts the exact names are labelled `read` and three lookalikes `modify` directly (in that earlier tree; the staged hook test now covers four of the seven lookalikes, the server test all seven). Branch order, lookalikes, standing-grant repositories and the offline fail-closed claim were confirmed as written.

**Scope correction from Identity and Security (09:59):** the read moved out of `EFFECT_ENTRIES` into an exact full-name set, so it enrolls no grant route and the split segmentation keeps the unknown-action path. Tests now cover the split lookalikes and unchanged same-level proof. **Second read (fresh reviewer, 10:01 PST) on the revised tree:** conditions (a) to (d) hold; sign-in and matched entries are not overridden; the hook fast path still defers to the server. One concern: the ELI16 still described the rejected table-entry design. Fixed, with the release note wording, before the final read.

**Final read (same reviewer, on tree 07cadc71): Concur with the review.** Only the three doc files changed from 0b80d719, the tree the reviewer read second; the ELI16, release note and this artifact now match the code. Identity and Security's own source concurrence on 0b80d719 is message 8d6b1967-c352-4064-a210-7ea5b95ec223 (4 Dec, 10:01 PST).

## Evidence pointers

- Ruling: message 0d0e3f1b-8672-4d48-b360-8945982918aa (echo-identity-and-security-levels, 4 Dec 09:52 PST).
- Scope corrections: message 50cca18c-18d1-41ae-90ea-6231a9116889 (echo-identity-and-security-levels, 4 Dec 09:59 PST).
- The two cards: trust-grant-record seq 22 and 23 in `.instar/state/coherence-journal/m_9a4a7b7338e7e5aebeda73c0e853ae4c.trust-grant-record.jsonl`; withdrawn 4 Dec 09:53 PST.

**Spec-converge round 1 changes (after the notes above):** the hook list is now generated from the server set rather than written twice, and the hook checks it first, matching the server's precedence. Tests added: the generated hook contains exactly the server set; an imported machine whose server is unreachable refuses both spellings (exit 2); the hook-agreement test now runs over every member of the set. The notes above describe the earlier tree and need a fresh reviewer read on the new staged tree before commit.

**Second pass on the converged tree (5eac6f99, 2026-12-04 10:33 PST): Concur with the review.** A fresh reviewer read this artifact, the staged source diff and the surrounding effect-kinds code, and both tests (not the spec or `docs/signal-vs-authority.md`; no tests were run). It confirmed:
- the sign-in check still runs first and the exact-name check runs before the table and verb rules, on the raw name;
- the names sit outside `EFFECT_ENTRIES`, so the grant-proof and legacy-read paths are unchanged;
- the generated hook list is valid JavaScript and is checked first;
- the imported, all-legacy and not-imported machine cases behave as stated;
- reading the assertions, the tests would fail if the source change were reverted;
- the multi-machine and rollback answers are accurate.
This paragraph is the only change after that tree.
