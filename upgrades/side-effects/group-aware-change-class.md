# Side-Effects Review — Group-aware change class

**Version / slug:** `group-aware-change-class`
**Date:** `2026-12-04`
**Author:** `Echo (Small Failures, Big Delays project)`
**Second-pass reviewer:** `independent reviewer subagent, 4 Dec 2026: concurred (see the Second-pass review section below)`
**Change class:** `Change class: capability — ladder: not applicable: a merge-tool behaviour for group pull requests (no shipped agent surface, no config key), declared this way per docs/specs/fix-classification.md for an internal-tool change`
**Tier:** 1. **Size:** 5 files, 179 lines added and 7 removed (about 110 lines of code, about 70 lines of tests). **Effort:** small, one build session.
**Commitment:** CMT-2783. **Ruling:** Chief of Staff, 4 December 2026 22:28, item 5; basis the owner's messages 154378 and 154380 ("we do NOT need all of this over the top security"; bypass process hoops on the merge path).
**Spec:** `docs/specs/group-aware-change-class.md` (ELI16: `docs/specs/group-aware-change-class.eli16.md`).

## Summary of the change

Since 4 December evening the test line verifies up to ten pull requests together on a `verify/group-YYYYMMDD-NN` branch and lands the group as one pull request with a merge commit; members are closed merged-through-group. The change-class judge (`changeClassRefusal()`, `docs/specs/fix-classification.md`) expects one `Change class:` line per pull request and caps own commits at 50 and inherited pull requests at 20, so it refused every group pull request (#4269 fully green and blocked).

This change adds `isGroupPromotion()` and `parseGroupMembers()` to `scripts/lib/change-class.mjs`, and `groupChangeClass()` to `scripts/lib/change-class-github.mjs`. For a head matching `^verify/group-\d{8}-\d{2,3}$` onto `main`, the judge reads each member named in the group description (at most 25), parses each member's own declaration with the existing `parseDeclaration`, and records each as `ok` or `owed` with a reason. It never refuses, and the own-commit and inherited caps are skipped. `buildMergeBody()` writes one `Member #N change class:` line per member before the trailer block. `scripts/safe-merge.mjs` passes `headRefName`/`baseRefName` so a group is recognised before any read, skips the second read for a group, logs each member, and includes the per-member result in `--check-only` output, which the verifier's mirror consumes. Ordinary pull requests and `LIMITS` are unchanged; an ordinary merge body is byte-identical.

The declared class is `correction` with a non-`internal:` surface. Reviewer note: the code is in the merge tool, but the surface is the owner-visible outcome (verified work landing on main); the switched-off set is unchanged (no feature flag is added, removed or switched).

## Decision-point inventory

- `isGroupPromotion` (new) — add — exact anchored head-ref pattern plus base `main`; selects the warn-only group path.
- `changeClassRefusal` (safe-merge change-class step) — modify — for a group, returns a pass with per-member `ok`/`owed` instead of a refusal; ordinary path unchanged.
- Own-commit cap (50) and inherited-pull-request cap (20) — modify — not applied to a group; still applied to every ordinary pull request.
- safe-merge second change-class read — modify — skipped for a group only.
- `buildMergeBody` — modify — adds per-member lines for a group; ordinary body byte-identical.
- Required-contexts / `instar/local-verify` floor, head pin — pass-through — unchanged and still applied to groups.

---

## 1. Over-block

This change only removes refusals; it adds none. Before it, every group pull request was over-blocked (all of them refused regardless of their members' declarations or test results). After it, a group is never refused by the change-class step. Ordinary pull requests are refused exactly as before; the tests confirm a missing line and more than 50 commits still refuse an ordinary pull request. A group-shaped head onto a base other than `main` is treated as ordinary and can still be refused, which is intended.

---

## 2. Under-block

Honest list of what now lands that the old judge would have stopped if it had judged each member alone:

- **A member with a missing or wrong declaration lands.** It is recorded as `owed` in the merge commit (`Member #N change class: owed`) and printed by safe-merge, and the Small Failures project reports owed members <!-- tracked: CMT-2783 -->. Nothing refuses it.
- **A member that declares `correction` but really adds or switches on a dark feature lands.** The switched-off set guard is measured on the group as a whole, not per member, and the group path does not apply the per-class set rule. The member's line is recorded, not checked against the set.
- **A `class-challenged` label on a member is not read** on the group path, so a challenged member lands with its declared class recorded.
- **A member missing from the group description** is not read and gets no line in the merge body. The test line's group writer is the only producer of that description.
- **More than 25 members** are truncated (`truncated: true`); the test line's groups are capped at ten, so this does not occur in practice.
- **A rate limit or unreadable member** records that member and every later one as `owed`; the group still lands.

The ruling accepts these: change class must not block a green group.

---

## 3. Level-of-abstraction fit

Right layer. The group recognition sits in the one trusted judge that already owns the change-class decision, and uses the same declaration parser, so there is no parallel check. The decision about whether a group's code is safe stays with the layer that already owns it: the verifier's full run on the exact head, surfaced as the required `instar/local-verify` status, which safe-merge enforces independently.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.
- [ ] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] Yes, with brittle logic — STOP.

For groups, the change-class step moves from blocking authority to signal: per-member `ok`/`owed` records in the merge body and the `--check-only` output, read by people and the Small Failures project. The branch-name test is a structural predicate that relaxes a refusal; it grants nothing on its own. A borrowed `verify/group-…` name is not a bypass: the group path also requires the head branch to be in this repository and the author to be the repository owner or the agent's own login (the logins safe-merge already trusts); anything else is judged as an ordinary pull request. This closes the concern the second-pass review raised below: safe-merge requests a verify for any pull request without a record, so the required status alone did not stop a borrowed name.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. "Is this a group promotion?" is an enumerable invariant (an exact anchored pattern on the head ref plus base `main`). Whether a group may land with owed members is settled by the operator ruling, not by a heuristic. The decision-points table is in the spec.

---

## 5. Interactions

- **Shadowing:** the group check runs at the start of `changeClassRefusal`, before the existing reads, so for a group it replaces the ordinary change-class path entirely. It runs before and independently of the required-contexts check, which it does not shadow: the contexts check still runs afterwards and can still refuse.
- **Double-fire:** the verifier's mirror and safe-merge both call the same judge (the mirror through `safe-merge --check-only`), so they agree; neither writes anything that the other reads back.
- **Races:** a group takes no second read. If a member's description changes between the read and the merge, the merge body records the first read. That only changes a recorded line, not whether the group lands.
- **Feedback loops:** none. The merge-body lines are written once and not read back by any check.
- **GitHub request budget:** a group costs one read of the group pull request plus one per member (at most 25), within the existing per-evaluation budget; a rate limit stops further member reads and marks the rest owed.

---

## 6. External surfaces

- **GitHub:** group merge commits gain `Member #N change class:` lines above the trailers; group pull requests now merge instead of being refused. `safe-merge --check-only` output gains a `changeClass` field for groups only.
- **Other agents / install base:** each machine gets the behaviour when its installed safe-merge updates; a machine on an older install keeps refusing groups until it updates.
- **Persistent state:** only the merge commit text in git.
- **Operator surface:** no operator-facing actions. The interim status route until this lands is the Throughput session's, under the Chief of Staff's bounded route (conditions a to e).

---

## 6b. Operator-surface quality

No operator surface — not applicable.

---

## 6c. Delight the user

- Screenshots: no visible change — this changes the merge tool's change-class step and merge commit text; no screen a person sees is touched.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local by design, over unified sources.** safe-merge runs on the machine that invokes it and reads the group and its members live from GitHub, which is shared. The durable record is the merge commit in git, which is on every machine. No notices, no generated URLs, no new status routes (`/status`, `/health`, `/capabilities` and `/channels` are unchanged), and no durable machine-local state.

---

## 8. Rollback cost

Pure code change: revert the commit and ship a patch. No data migration and no agent state repair. Merge commits already written keep their `Member #N` lines, which are plain text that nothing reads. After a revert, group pull requests are refused again and the interim Throughput route applies until a fix is reinstated.

---

## Conclusion

This carries out the Chief of Staff's 4 December ruling: the change-class judge no longer blocks a verified group and records each member's declaration as `ok` or `owed` instead. Ordinary pull requests are untouched. The accepted cost is the under-block in section 2: a member with a wrong or missing declaration lands, recorded as owed and reported by the Small Failures project <!-- tracked: CMT-2783 -->. The test safety of a group is unaffected because the required verifier status on the exact head is still enforced. Clear to ship.

---

## Second-pass review (if required)

Not required for Tier 1.

---

## Evidence pointers

- Observed: group pull request #4269 fully green and refused by the change-class judge on 4 December 2026.
- `tests/unit/change-class-refusal.test.ts`, describe "group promotions": predicate truth table; member parsing with dedupe and the 25 cap; a group with no line and 60 commits passing with members `ok`/`owed`/`owed` and the exact merge body; a group recognised from the caller's refs when the pull request read fails; a member rate limit giving `owed`; ordinary pull requests still refused; ordinary merge body byte-identical.
- Run on the Mac mini, 4 December 2026 22:32: `change-class-refusal` unit, 25 passed; `safe-merge-change-class-second-read` integration, 5 passed.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This is a code defect in the merge tool (a check built for single changes applied to groups), not a prompt, hook, config, skill or standards-text defect, and it adds no self-triggered controller.

## Second-pass review
Reviewer: independent subagent, 4 Dec 2026
Verdict: Concern raised: the forged-branch-name claim in §4 (and spec line 57) is wrong. Exemption is by name only: `scripts/lib/change-class-github.mjs:327` and `:338`, fed by `scripts/safe-merge.mjs:1333`. The change-class line also widens the exception for internal tools.

- B1: `isGroupPromotion` checks only the head ref against `^verify/group-\d{8}-\d{2,3}$` and the base `main`. There is no ruleset on `verify/*` (the GitHub rules for `verify/group-20261204-01` return `[]`; the only rulesets are main protection and tag protection). The check does not look at `isCrossRepository` or the author. Any agent branch, or any fork branch, can take that name.
- The §4 claim "only the verifier's full run produces that status" does not hold. `checkLocalFloor` (`safe-merge.mjs` around lines 650-659) itself POSTs `/local-verify {pr}` for any PR that has no record, and an individually verified ordinary PR gets `instar/local-verify` on its own head. A PR with a forged name therefore still has to pass its tests, but it skips the change-class judgment entirely: the set guard, the challenge label, the fork-correction refusal and the commit caps. That contradicts "ordinary PRs unchanged". Nothing under `src/` knows about groups, so the verifier record has no group marker that could be used instead.
- Smallest fix: recognise a group only when `view.isCrossRepository === false` and the PR author is in `allowedLogins` (the operator or the agent login that safe-merge already computes). Pass both from safe-merge, and apply the same test on the `ev.view` path, using `head.repo.full_name === repo` and `user.login`. Then reword §4 and spec line 57 to say that a forged name skips the class step but not the tests.
- B2: ordinary path checked. `groupMembers` defaults to `[]`, so the merge body is byte-identical. `LIMITS` are untouched. The second read is unchanged for non-groups. `groupChangeClass` wraps every `client.rest` and `parseDeclaration` in try/catch, and `sanitiseTrailerValue(null)` gives an empty string (a group head that cannot be read gives an empty `Change-Class-Head:`, which is cosmetic). I found no throw that turns into a refusal or a crash.
- B3: `--rebase` is refused for every PR before the group branch, which is consistent. The default `--merge` lands groups as merge commits. `--squash` still carries the body, so the record survives.
- Change-class line: `correction … surface: group pull requests can land` describes a merge-tool behaviour. fix-classification.md point 1 (line 171) says an internal-tool correction must be declared `capability — ladder: not applicable: <reason>` until the registry marker exists, and that spec classifies itself the same way (line 330). Supporting a new group shape is also closer to a new capability. Suggested line: `Change class: capability — ladder: not applicable: development-process merge check with no fleet runtime; reversed by reverting the group path in changeClassRefusal()`.


### Resolution of the second-pass concern (author, 4 Dec 2026 22:45)

- Fixed as the reviewer proposed: `changeClassRefusal` recognises a group only when `isCrossRepository === false` and the author is in `allowedLogins` on the caller-refs path, and only when `head.repo.full_name` equals the repository and `user.login` is in `allowedLogins` on the REST path. safe-merge passes `view.author.login` and `view.isCrossRepository` (it already read both).
- New test: a fork, an unlisted author, refs without author proof, and a cross-repository head are all judged as ordinary pull requests and refused.
- The branch pattern now accepts the live line's suffixes (`-r4`, `-staged`, `-stacked`); every group pull request on 4 Dec used one, so the exact pattern would have missed #4269. Safe because the name is no longer the proof.
- Change class line switched to `capability — ladder: not applicable: …` as the reviewer cited from fix-classification.md.
- §4 and the spec's bypass paragraph are corrected.

## Second-pass re-review
Reviewer: independent subagent, 4 Dec 2026. Verdict: Concur. Both group paths now require a same-repository head (`isCrossRepository === false`, or `head.repo.full_name` equal to the repository) and an author in `allowedLogins`; safe-merge passes `author.login` and `isCrossRepository`; the class line is `capability — ladder: not applicable`; §4 and spec line 57 are corrected. The widened suffix pattern is acceptable now that the name is not the proof. Residual (accepted, not a blocker): the agent's own login authors ordinary PRs too, so any agent session can still name a branch `verify/group-…` to skip the class step for its own PR. Tests still apply, and it is the same trusted principal.
