# Convergence Report — Cross-model reviewer: load the newest instar, name the real failure, allow a model override

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds) through the script; a direct GPT-tier read ran every round

This spec is the fix for the sanctioned script's external pass, so that pass could not run through the script during its own convergence (the same stale-dist / refused-model failure it repairs). Each round therefore ran a direct `codex exec --json -m gpt-6.2-astra` read on the Studio with the skill's own `reviewer-cross-model.md` template and the full spec text. That is a real GPT-tier outside read with the sanctioned prompt, but not the script's instrumented path (the reviewer could not open the repository and said so), so the frontmatter records `degraded-all-rounds`, with the reason, rather than a clean `codex-cli:` pass. Gemini's client is retired by Google and did not run. The approver should read this before applying `approved: true`.

## ELI10 Overview

Before Echo builds anything from a design, an outside model (GPT, through the Codex tool) reads the design as a check on the blind spots Echo's own reviewers share. For a whole day that read never happened and the reports could only say "error". The script that runs it was loading an old copy of Echo's code it found in the Studio's source folder instead of the installed one; the old copy asked Codex for a model the account no longer allows; Codex said so, the script threw the message away, and the script's own "is the reviewer available?" check kept saying yes because it only looked for the program and a login.

The fix makes the script load the newest copy of the code and say which one it chose, report failures from a fixed set of plain phrases (never raw tool output), try the other reviewer model once before giving up, record a genuinely dead reviewer as inactive with its reason, and let the person running a review pick the model on the command line. The main tradeoff is caution over cleverness: the "inactive" mark is a signal that shows in the report; it never lifts the rule that an outside review is mandatory, so nobody can skip the outside read by letting it fail.

## Original vs Converged

- Originally a dead reviewer's `inactive` record would have switched off the "external review is mandatory" rule. Reviewers showed that this reverses a documented safeguard (the rule guards against switching a reviewer off to dodge it), that the record would be written by the very run that benefits from skipping, and that the next detection would have re-armed the reviewer anyway. Converged: the record is a signal only; detection reads the last real outcome before claiming availability; the dead call is skipped only within the same convergence and only on that convergence's own records; a named `--family` run always probes.
- Originally the failure `detail` was the first 160 characters of whatever the provider threw. Converged: a closed set of templates with validated fields; the codex JSON message is used only to classify; a sentinel test proves nothing copied reaches stderr or the report.
- Originally "prefer the highest package version". Converged: ties prefer the installed package, a checkout whose `dist` is older than its own `package.json` sorts below every install with a "rebuild" line, and the limit (a stale build copied after the manifest changed) is named.
- Originally one retry onto the balanced model. Converged: one retry onto the other reviewer-grade tier, skipped when it resolves to the same effective model; a single refused `--codex-model` run never marks a working default reviewer inactive (two distinct refused models or a retired client are the threshold).
- Added: SKILL.md Phase 3 sentence distinguishing a recorded refusal from a deactivation; `--codex-model` refused with other families; migration parity verified against the migrator's `alwaysOverwrite` entry; fixtures from captured vendor output, scrubbed.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes | Standards-Conformance Gate | Cross-model |
|-----------|-----------------------|-----------------|-------------|--------------|----------------------------|-------------|
| 1 | lessons-aware, decision-completeness, security; codex (direct) | 2 internal + 4 codex (overlapping) | 8 | signal-only `inactive`, outcome record kind read by detection, templated detail, tie-break + stale-dist rule, effective-model check, migration VERIFIED, ELI16 names | ran (9 flags) | gpt-6.2-astra direct read: 4 design |
| 2 | lessons-aware; codex (direct) | 1 internal + 3 codex | 9 | refusedModels + two-model threshold, specHash-scoped skip, SKILL.md Phase 3 sentence, templates only (no copied text), `ts`, wrapper catch path | ran (8 flags) | gpt-6.2-astra direct read: 3 design |
| 3 (cap) | none blocking; codex (direct) 4 design, folded post-cap | 0 blocking | 7 | run-id for convergence identity; locked read-modify-write for the history; two-model threshold applied to the in-convergence skip; `weekly-pool-exhausted` in the outcome schema; retry onto the other tier | ran (7 flags) | gpt-6.2-astra direct read: 4 design, all folded post-cap |

Per-round internal reviewer model: `claude-opus-5-5` subagents from a `claude-fable-5-1` authoring session.

## Proportion

Tier 1 (a dev-only script and one classification helper; reversible), ~110 spec lines, 3 rounds of the 3-round cap. In proportion: each round removed a defect that would have let the fix misreport (a self-authored exemption, free text in a committed report, a false "inactive" from one chosen model).

## Left behind

- The activation history keeps its 2000-line cap; the writer now holds a lock for the whole read-modify-write (folded post-cap from the round-3 GPT read), so the earlier "a lost line only under-reports" argument is withdrawn rather than relied on.
- The stale-dist mtime rule cannot see an old build copied in after the manifest changed; bounded by the version comparison and named in A.
- The 7-day mandatory window and the 2000-line history cap are pre-existing and unchanged.
- The Studio checkout's stale `dist/` is Stewardship's to rebuild or remove; this fix stops preferring it.
- Detection still reports an untried reviewer as available; the first run decides, as today.
- Gemini's retired client is recorded, not replaced; an Antigravity login kind is out of scope.
- The two feedback items (fb-b5946d0f-a99, fb-15744a5a-291) named the model pin without the stale-dist cause; this spec supersedes them.

## Full Findings Catalog

### Round 1

Gate: 9 flags (Verify the State ×2, Judgment Within Floors ×2, Never Silently Cut, Signal vs Authority, Close the Loop, Fixture Realness, Maturation Path).

- **lessons-aware** (SERIOUS): D reverses the union-over-time mandate and detection re-arms a dead reviewer (DESIGN, folded: signal-only, outcome kind read by detection); 160-char cap underived (DESIGN-light, folded: templates, no cap needed); path arithmetic (PRECISION, folded); ELI16 undefined names (PRECISION, folded); migration claim unverified (PRECISION, folded: VERIFIED against PostUpdateMigrator.ts:3713-3717).
- **decision-completeness** (MINOR): D self-defeating because detect-only re-records `true` (DESIGN, folded); contradiction with SKILL.md:179 (DESIGN, folded: mandate untouched); package-root path, retry when already balanced, flag with other families, 160 basis (PRECISION, folded).
- **security** (MINOR): self-authored exemption as authority (DESIGN, folded: signal only); detail from raw stderr into a committed report (PRECISION then DESIGN in round 2, folded: templates only); same-principal candidates (PRECISION, noted); history read-modify-write race (PRECISION, accepted); flag clean.
- **codex gpt-6.2-astra (direct)**: A can still pick a stale build on a version tie (DESIGN, folded: installed wins ties, mtime rule, limit named); B cannot guarantee confidentiality by truncation (DESIGN, folded: templates, sentinel test); C needs an effective-model check and a mixed-outcome rule (DESIGN, folded); D needs a recovery path and an evidence threshold (DESIGN, folded: `--family` probe, two distinct refused models); separate retry stubs (PRECISION, folded).

### Round 2

Gate: 8 flags (Verify the State ×3, Judgment Within Floors, Signal vs Authority, Never Silently Cut, Maturation Path, Agent Awareness).

- **lessons-aware** (one DESIGN): D's `frameworks:false` on rounds 2+ matches the SKILL.md "gone at round N fails validation" signature (DESIGN, folded: Phase 3 sentence + detection honesty separated from skipping); 160/200 inconsistency, `at` vs `ts`, wrapper catch path raw (PRECISION, folded).
- **decision-completeness + security** (MINOR, no DESIGN): 160 residue, `--round` carrier, outcome write path, mtime false positive note, YAML scalar, fixture scrubbing, `/home/` redaction (PRECISION, all folded).
- **codex gpt-6.2-astra (direct)**: envelope-matched stderr line still free-form (DESIGN, folded: message used only to classify, never rendered); single-model refusal could suppress a working reviewer (DESIGN, folded: `refusedModels`, two-model threshold); skip keyed to machine-wide outcome (DESIGN, folded: `specHash` scope, interleaved-convergences test); summary restatements inconsistent (PRECISION, folded).

### Round 3 (cap)

Gate: 7 flags. Two folded before the final reviewers' reports (retry onto the other tier when the balanced model was refused first; the in-convergence skip uses the same two-model threshold as detection).

- **lessons-aware + decision-completeness + security** (CLEAN): no DESIGN-class item; one accepted-risk candidate (after a genuine two-model refusal the machine records `false`, so once the 7-day window holds no `true` the mandate lapses through the ordinary path for that machine, as for any unavailable reviewer; the banner stays loud and round 1 of each convergence re-probes). Counts: frontloaded 10, cheap tags 0, contested-then-cleared 2, open user-decisions 0.
- **codex gpt-6.2-astra (direct read, on the round-2 text)**: convergence identity by `specHash` collides for identical text (DESIGN, folded post-cap: `--run-id` minted by `/spec-converge`, `specHash` fallback named); the history read-modify-write can drop an in-window `true` or a recovery `ok` (DESIGN, folded post-cap: exclusive lock around the whole write, two-writer test; the earlier "only under-reports" claim withdrawn); the in-convergence skip accepted any refusal (DESIGN, already folded before the read landed: two-model threshold); `weekly-pool-exhausted` missing from the outcome schema (DESIGN, folded post-cap). These four folds were made after the final internal round and are not re-reviewed.

## Convergence verdict

Converged at round 3, the Tier-1 cap. The final internal round found nothing that changes what gets built; the direct GPT read's four items were folded as clarifications after that round (not re-reviewed) and are listed above. 24 items left behind across the three rounds. Cross-model posture: `degraded-all-rounds` through the script (which this spec repairs), with a direct gpt-6.2-astra read every round as recorded in the banner. Spec is ready to approve and build as one small PR through `/instar-dev` (CMT-2072).
