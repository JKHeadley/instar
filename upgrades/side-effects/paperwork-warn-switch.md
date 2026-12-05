# Side-Effects Review — paperwork warn-and-record switch

**Version / slug:** `paperwork-warn-switch`
**Date:** `2026-12-04`
**Author:** `Echo (Small Failures, Big Delays)`
**Second-pass reviewer:** `independent reviewer subagent, 4 Dec 2026: concurred (see the Second-pass review section below)`
**Tier:** 1. **Size:** 7 files, about 680 lines added and 116 removed (three scripts, one new shared module, three test files, one release fragment). **Effort:** about half a day including the Mac mini test transfer.
**Commitment:** CMT-2781. **Ruling:** Chief of Staff, 4 Dec 2026 20:50, basis the owner's messages 154378 and 154380.
**Change class:** `Change class: capability — ladder: not applicable: an operator-scoped switch read only by the instar repository's own local commit and push hooks (environment variable or a per-machine home-folder file), off by default, with no config key, no agent runtime and nothing shipped to the fleet's behaviour, reversed by removing the file or unsetting the variable`

(`dark: <key>` is not usable: fix-classification.md requires the key to join the measured switched-off set with a `feature-ladders.json` entry, and that set is built from config keys. This switch is not a config key by design, because the hooks run before TypeScript is compiled and read no config.)

## Summary of the change

Adds `scripts/lib/paperwork-mode.mjs`, a dependency-free module that resolves a mode (`warn` only when `INSTAR_PAPERWORK_MODE=warn`, or when `~/.instar/paperwork-mode` contains exactly `warn` and the test runner is not active; otherwise `refuse`) and records owed items to `~/.instar/paperwork-owed.jsonl`. `scripts/pre-push-gate.js` routes five paperwork checks (release-note format and presence, version-not-lower, fragment-required, internal-only lane, side-effects recency) through `paperworkError`, which pushes to `errors` exactly as before when the mode is `refuse`. `scripts/instar-dev-precommit.js` routes the /instar-dev trace and artifact checks, the Tier-1 overview and side-effects checks, and the Tier-2 spec stamps through `paperworkBlock`, which calls `blockCommit` exactly as before when the mode is `refuse`; in `warn` mode it records and continues, skipping only the steps that read the missing piece, and a new `finishWithoutTrace` still runs every trace-independent gate. Independently of mode, the commit check now prints `decision record: none (out of scope: no staged file the instar-dev gate reviews)` on the out-of-scope pass. Three unit test files cover both modes; 43 tests passed on the Mac mini on 4 Dec 2026 at 22:31.

## Decision-point inventory

- `pre-push-gate.js` sections 1, 2, 3b, 3c, 5 (paperwork) — modify — refuse becomes warn-and-record when the switch is on; unchanged when off.
- `instar-dev-precommit.js` trace gate (Step 4, 4.5, Step 5) and `enforceTier1` — modify — same.
- `instar-dev-precommit.js` Tier-2 spec stamps (Step 6, 7, 7.6) — modify — same; wrapped in a labelled block so the first owed item skips the rest of the spec reads.
- `instar-dev-precommit.js` out-of-scope pass — pass-through — same decision, one added stderr line.
- Every engineering gate in both hooks — pass-through — unchanged, still refuses in both modes.

---

## 1. Over-block

No new refusal is added. With the switch off every input is refused or passed exactly as today (the off-mode tests assert the same refusals and no owed record). With the switch on, strictly fewer inputs are refused. One residual: in warn mode with no trace, `finishWithoutTrace` calls the self-action and duplicate-build gates with an empty trace, so a self-action change that would have declared its convergence in the trace is refused for want of that declaration. That is the same refusal those gates give today for an undeclared change, and the remedy (write the trace) is unchanged.

---

## 2. Under-block

This change deliberately removes blocking authority, so it under-blocks by design when the switch is on. What each relaxed refusal protected, and what covers it now:

- **Missing release fragment** — protected against publish silently skipping a release for a change that merged without a note. Covered by Throughput generating a minimal note at group assembly (Chief ruling item 2). Residual: the generated note is minimal, so the user-facing wording is thinner than a hand-written one until someone adds it. <!-- tracked: CMT-2781 -->
- **Malformed note (missing sections, inline code in the user section)** — protected the published upgrade guide's shape. Covered by the same publish-time validator (`check-upgrade-guide.js`), which this change does not touch, so a malformed assembled guide still fails at publish rather than at push.
- **Version lower than the latest published guide** — protected against a decremented version. Residual: caught later at publish, not at push.
- **Internal-only lane used with runtime `src/` changes** — protected against user-facing release sections being auto-filled for a runtime change. Residual: a runtime change could ship with the internal-only wording; the owed record names it and the weekly report surfaces it. <!-- tracked: CMT-2781 -->
- **Side-effects review recency, trace and artifact presence/hash, Tier-1 overview** — protected the review discipline itself: that a written side-effects review exists and matches what was committed. Residual: a change can land with its review owed. Each such commit leaves an owed record naming the check, branch and head; Small Failures reads those records and reports owed items weekly. <!-- tracked: CMT-2781 -->
- **Tier-2 spec stamps (converged, approved, related-work, parent principle)** — protected against unconverged or unapproved specs driving code. Residual: a Tier-2 change can land without convergence while the switch is on. Mitigation: the switch is on only for Echo's machines and only until the first 106-merge Pacific day. <!-- tracked: CMT-2781 -->

Not relaxed, and still refusing: the destructive-operation and direct-LLM-HTTP lints, adapter contract evidence, the URL path guard, the audit-report secret scan and convergence stamp, the decision-record write, causal-autopsy validation, the untracked later-work marker check, the proposal-derived runbook gate, and the framework, operator-surface, delight, self-action and duplicate-build gates. CI, Local Verify and safe-merge never read the switch.

---

## 3. Level-of-abstraction fit

Right layer. The paperwork checks are deterministic presence and shape detectors (a file exists, a hash matches, a section heading is present). The switch lives in one shared module both hooks import, rather than as ad-hoc environment checks scattered across call sites, and each call site changes only its verb (`errors.push` → `paperworkError`, `blockCommit` → `paperworkBlock`). The owed record is a durable signal consumed by an existing reviewer (Small Failures' weekly report), not a new gate.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.
- [ ] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] ⚠️ Yes, with brittle logic — STOP.

When the switch is on, this change converts brittle blocking authority into signal: structural paperwork detectors that refused on their own now emit an owed record, and the decision about owed paperwork moves to a reviewer with context (the weekly Small Failures review, and the Chief of Staff for any hold). When the switch is off, nothing changes. No new blocking authority is added anywhere. The engineering gates that remain blocking are invariants over enumerable domains (a secret pattern, a forbidden call outside its funnel), which this change does not alter.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The mode resolution is an invariant over an enumerable domain: the variable or file is exactly `warn`, or it is not. The paperwork checks themselves are unchanged in what they detect.

---

## 5. Interactions

- **Shadowing:** in warn mode with no trace, the trace-reading steps are skipped; `finishWithoutTrace` explicitly re-runs every gate that does not need a trace, so the runbook, framework, operator-surface, delight, self-action and duplicate-build gates are not shadowed. In the Tier-2 path, the first owed spec stamp skips the remaining spec reads; the untracked later-work marker scan then runs on an empty spec (`specContent ?? ''`) and so finds nothing for an owed spec.
- **Double-fire:** the decision-record audit line is written once per commit as before; in warn mode the owed record is a second, separate file, never the decision record.
- **Races:** `~/.instar/paperwork-owed.jsonl` is append-only; two concurrent hooks on one machine each append one line. A failed append prints one line and never throws.
- **Feedback loops:** the side-effects recency check compares fragment and artifact modification times; in warn mode a stale review is recorded rather than prompting a placeholder artifact, which removes the placeholder-writing incentive that check's own comments warn about.
- **Owner scripts:** the new `decision record: none` line is printed to stderr only on the out-of-scope pass; scripts that parse stdout are unaffected.

---

## 6. External surfaces

- Other agents on the same machine: only if they commit or push in an instar checkout under the same home folder, where the per-machine file applies to them too. That is intended for Echo's machines.
- Install base: nothing. The hooks run only in the instar repository; no agent runtime, config default or migration changes.
- External systems: none. GitHub CI and safe-merge do not read the switch.
- Persistent state: one new append-only file, `~/.instar/paperwork-owed.jsonl`, per machine.
- Timing: none.
- **Operator surface:** no operator-facing actions. The switch is set by the agent on its own machines under the Chief's ruling; the owner is never asked to touch it.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

- Screenshots: no visible change — the change is to two local development hooks and their terminal output.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local BY DESIGN.** The switch is a per-machine file (or a per-process variable) and the owed record is a per-machine file. Reason: the hooks run on whichever machine makes the commit or push, before TypeScript is compiled and without the agent server, so there is no replication path they could use; and the ruling scopes the relaxation to Echo's development machines, so a machine that is not set up for it must keep refusing by default. Replicating the switch would widen the relaxation to machines the ruling did not cover. Pool-wide visibility of owed items comes from the weekly Small Failures review reading each machine's file. <!-- tracked: CMT-2781 -->

No user-facing notices, no URLs, no topic-bound state. No `/status`, `/health`, `/capabilities` or `/channels` answer is added or changed.

---

## 8. Rollback cost

- **Turn off:** delete `~/.instar/paperwork-mode` on each machine (or write anything but `warn`) and unset `INSTAR_PAPERWORK_MODE`. The next commit or push refuses as before. This is the planned end state after the first 106-merge Pacific day. <!-- tracked: CMT-2781 -->
- **Hot-fix release:** pure revert of the scripts; with the switch off the code path is already byte-for-byte today's behaviour.
- **Data migration:** none. The owed-record file can be kept as history or deleted.
- **Agent state repair:** none.
- **User visibility:** none.

---

## Conclusion

The review confirmed the switch removes refusal authority only for enumerated paperwork checks, only when explicitly turned on per machine, and replaces each refusal with a durable owed record. The honest cost is under-block on review discipline while the switch is on, bounded by its machine scope, its end condition, the generated release note at group assembly, and the weekly owed-items report. With the switch off, behaviour is unchanged apart from one added stderr line on out-of-scope commits. Clear to ship.

---

## Second-pass review (if required)

Not required for Tier 1.

---

## Evidence pointers

- `tests/unit/paperwork-mode.test.ts`, `tests/unit/pre-push-gate.test.ts`, `tests/unit/instar-dev-precommit-sha-error.test.ts`: 43 passed on the Mac mini, 4 Dec 2026 22:31 Pacific.
- Incidents: the five 4 Dec paperwork refusals (Safe Merge trace hash; SEC-191 Tier-2 stamp; Lifeline push missing note, inline code in the user section, note newer than review) and the owner scripts that stopped after passing commits (#4244, #4230).

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This is a policy relaxation under a ruling plus one diagnostic line, not a fix to a defective prompt, hook, config, skill or standard, and it adds no self-triggered controller.

## Second-pass review
Reviewer: independent subagent, 4 Dec 2026
Verdict: Concur with the review

- Switch OFF, pre-push: `paperworkError` does `errors.push(message)` with the same text at all seven converted call sites; the module is loaded with a dynamic import that falls back to refuse mode, and the banner prints only in warn mode. Output unchanged.
- Switch OFF, pre-commit: `paperworkBlock` calls `blockCommit` first, which runs `process.exit(1)`, so every converted refusal exits with the same text in the same order. That covers Step 4, Step 4.5, Step 5, the Tier-1 ELI16 and side-effects branches (the restructured if/else-if nesting gives the same order), and every Tier-2 spec stamp. The new `paperworkOwed.includes` guard at Step 4.5 is always false in refuse mode. The only OFF-mode difference is the new stderr line on the out-of-scope pass (`instar-dev-precommit.js` around line 344). The artifact states this, and the exit code stays 0.
- No real safety check was converted. The secret scan, destructive-op and LLM-HTTP lints, causal-autopsy validation, the orphan-deferral blockCommit, the runbook gate and the framework, operator-surface, delight, self-action and duplicate-build gates all still call `blockCommit` directly.
- Fall-through: with no trace, `finishWithoutTrace()` exits before `freshestTraceEntry.file` is dereferenced. When the Step 5 fallback sets `validTrace` to the Step 4.5 trace, that trace is non-null there. When a spec stamp is owed, the labelled block breaks before `specFm` or `eli16Result` are read. The orphan scan gets `specContent ?? ''`. The final OK line, which reads `eli16Result.charCount`, is reached only when nothing is owed. I found no crash path.
- `finishWithoutTrace` skips only checks that need a trace, a spec or an artifact. The artifact-content gates (framework, operator-surface, delight) return early when they get `{}`, so in practice they do nothing without a trace. That is acceptable because the trace and artifact are the owed item, but it means "still runs" in §5 is nominal for those three.
- A2: the switch is read only from `INSTAR_PAPERWORK_MODE` or `$HOME/.instar/paperwork-mode`. No repository file is consulted, and no workflow in `.github` runs either hook. Residual (not new): a commit that edits `.husky/*` could export the variable, but such a commit could equally remove the gate.
- Minor: in warn mode the decision-audit line is finalised as a pass, so owed commits are visible only through `~/.instar/paperwork-owed.jsonl`. The weekly report must read that file (CMT-2781).
- Change-class line `capability — ladder: not applicable: <reason>` is a valid route under fix-classification.md point 5, and the reason given (local hooks only, no fleet runtime) fits.

## Group-review repair (5 Dec 2026, 01:05)

The group's independent reviewer found that warn mode could pass a commit without running the untracked later-work marker check, which the spec lists under "What stays refusing". The check reads the spec the trace names, so with no trace (or a trace spec that was owed and never read) it had no text to scan, and the no-trace path exited before reaching it.

Repair: the check is now one function, `enforceNoOrphanDeferrals(spec, content)`. When the trace's spec was read it scans that spec, unchanged. When it was not, it scans every readable staged spec (`docs/specs/*.md`, not the ELI16 overviews, read from the index), on both the no-trace path and the main path. The detector's constants and `findOrphanDeferrals` moved, text unchanged, above the point where the no-trace path exits, because they were declared after it.

Refuse mode is unchanged: there, a missing trace or an unreadable trace spec refuses before this check, exactly as before. Two new tests in `tests/unit/instar-dev-precommit-sha-error.test.ts` cover warn mode with no trace: an untracked marker in a staged spec still refuses, and a tracked one passes.

The same review found the e2e fixture fault (the copied hook lacked `scripts/lib/paperwork-mode.mjs`), repaired in c7b0d7fe.
