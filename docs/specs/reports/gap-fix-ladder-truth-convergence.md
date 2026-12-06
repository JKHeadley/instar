# Convergence Report — The feature ladder tells the truth about gap fixes

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's codex CLI on all six rounds (status ok each time; verdict "serious issues" each round, with findings narrowing from design to edge cases). A clean-door Anthropic read (claude-code:claude-fable-5-2, same family, booked separately) also ran every round. Gemini was not installed on this machine.

related-work-review-sha256: ff9166add9147b795adea61714619a5babab0f53f65e9c0a8365b339d604ad87

## ELI10 Overview

Instar keeps a list, the maturation ladder, of every feature that is not fully switched on, with how far it has got and whether there is evidence it works. Reviews read the list to decide what to switch on next. On 5 December the Gap Fixes Go Live session found the list wrong in three ways: features shown as running that are off, features switched on that never show any sign of running but raise no alarm, and twelve fixes missing from the list entirely.

This change makes the list say what the code actually does when a setting is left blank (each entry declares it, and a test checks it against the code), adds a "silent" alarm for features that have been on, or in practice, for longer than their evidence window with nothing recorded, adds the twelve missing rows, and adds a commit check that refuses a new config read with an off or practice default when no list entry covers it.

The tradeoff: the commit check can only block where it can prove a line reads the agent's own configuration; elsewhere it prints advice. Nothing here switches any feature on or off.

## Original vs Converged

- **Unset readings.** Originally a hand-placed "blank means off" marker on eight entries. Reviewers showed about 40 more entries had the same risk and the marker could not express "blank means on". Now every entry outside the dev-gated registry must declare off, on or dev-gated, checked against every read of its path by a shared TypeScript scanner, and the declaration applies to both the live and the shipped read.
- **The silence alarm.** Originally "no data for longer than the window", raised into the existing review queue. Reviewers showed it would be hidden by 39 old open commitments, conflated "never ran" with "stopped", excluded practice features (the exact forgotten case), and its clock reset on every restart. Now it has its own key and cooldown, can be routed to Gap Fixes, separates kinds (none in window, quiet with last run, unknown source), covers practice and fully rolled-out features, refuses to judge from incomplete logs, and keeps its clocks in an atomically written state file seeded from evidence on disk.
- **The commit check.** Originally a regex lint that blocked on any matching line. Reviewers showed it missed about a third of the cited read sites and could block unrelated code. Now it uses the TypeScript compiler, blocks only on reads it can trace to the agent config with no covering row, and advises on the rest.
- **Rows.** Two rows that delete data or re-send to other agents became sensitive, so the ladder never starts them by itself; codex wedge recovery gained its parent switch; rare rows got 30-day windows and sensitive rows 14-day soaks.
- **Facts corrected.** The ladder is itself development-agent gated (its ladder line is now maturation.ladder), and the change class is capability.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | all six lenses (3 combined internal), codex, clean door | about 20 | 25+ precision | rewrite: per-entry unset, silent kinds, own raise key, lint patterns |
| 2 | lessons (2), integration (7), sec/adv (1), codex (4), clean door (4) | 15 | 20 | scanner on the compiler API, practice included, state carried across rotation |
| 3 | integration (2), codex (3), clean door (4); lessons and sec/adv 0 | 9 | 13 | cast unwrapping, raw values, harmed first, config provenance |
| 4 | all five: unsaved clock | 6 (one root cause) | 6 | persisted state file |
| 5 | integration (2), codex (4), clean door (3); lessons and sec/adv 0 | 9, all local | 7 | provenance, exact paths, lastRunAt, sensitive rows |
| 6 | lessons (1, one-line), codex (4), clean door (3); integration and sec/adv 0 | 8, all local | see below | fixed in passing (at-final clock, stale vs silent dates, cut readings, exact key role, stamps, overflow) |

Standards-Conformance Gate: ran each round via the Studio route (markdown body; the M5's local route is unreliable): round 1 ran (10 flags), round 2 ran (10 flags), round 3 ran (8 flags), round 4 ran (9 flags), round 5 ran (9 flags), round 6 ran (11 flags). Every flag was handed to the reviewers; the remaining ones are dispositioned under Left behind.

Internal reviewer model: the authoring session's model (claude-opus-5-5) for all three combined internal reviewers in every round.

## Proportion

Tier 2. The spec is about 300 lines for a change touching the ladder module, its service, the registry (twelve rows plus about 48 declarations), a new scanner and lint, a state file and an awareness entry. Six rounds used of six. The external GPT reviewer never went clean, which matches the recorded pattern for large specs: every round brought new, non-repeating, narrowing points.

## Left behind

Design findings accepted at the cap, none about safety, security or data loss:
- Raise times and the silence clock are per machine, so after a lease handover a closed silent raise can come back one cooldown early. Open commitments still prevent duplicates. Cross-machine continuity would need a replicated store for an advisory signal; not worth it here.
- The commit check only advises on reads through parameters or passed options. Using the full type checker, or a typed flag accessor, would resolve them; both are out of proportion for this change (a project-wide type program in a commit hook, or rewriting about 300 reads). The block/advise split of the nineteen fixtures is recorded in the side-effects artifact; the accessor is offered to Feature Maturation.
- A per-feature raise for each silent feature, rather than one digest commitment per sweep. Kept per feature so each gets its own disposition; the backlog arithmetic (about six days) is stated.
- After a revert, the older build raises false "harmed" for the entries that move back. Documented in Rollback; the review closes them.
- A dev-gated declaration accepts an opt-in consumer beside a gate read without proving the consumer receives the gated value. The common case (a resolved value passed down) is right; a wrong one is caught by the silence alarm.

Standards-Conformance flags not taken as design changes, with reasons: the fixed limits (five raises per pass, windows, soaks, thresholds) are the parent spec's existing brakes and defaults, each with a stated basis and the receiving review as arbiter; "Cross-Store Coherence" is answered by the declared-versus-code test; "Observability" (fired and error counts do not prove outcomes) is the parent ladder's design and out of scope; "A decision that can block must live where checks see it": the lint lives in scripts/ like every other repository lint and its scanner is unit-tested; "Recall by meaning": the related-work search was widened in round 2 (PR 4325, the July design, the dark-gate lint).

Precision items not iterated on: wording and definitions (dryRunDefault, plain switch and freshness bound are defined in the parent spec), the July inventory set-aside wording, and the related-work search breadth limits that the evidence block itself discloses.

## Full Findings Catalog

The findings, round by round and reviewer by reviewer, are kept in the session's review outputs; their resolutions are summarised in Original vs Converged and the Iteration Summary above. Highlights by reviewer:
- **Security, adversarial, scalability:** audit rotation reset clocks; lint pattern gaps (four dev-gate reads, casts, multi-line); raise flood and starvation; lease holder judging other machines; scanner cost. Security lens: no surface, every round.
- **Integration, decision-completeness, evidence:** wrong flag shape for codex wedge recovery; maturation.ladder is itself gated; change class; multi-machine posture; unset on not applied to the shipped read; reading-only rung changes arming the harm watch; loadConfig provenance; two rows needing sensitive.
- **Lessons-aware:** the July failure (findings into an unowned queue); the dev-gate default wrong for about 40 entries; practice excluded on a false premise; unsaved clocks; the at-final clock. Experience fit: the ordinary journey now reaches an owner (the Gap Fixes weekly sweep and an optional silent topic) with a disposition measure; the remaining stated limit is a rare fix whose evidence writer breaks, backstopped by the sweep.
- **External (codex):** heuristic blocking authority; quiet versus window dates; reminder practice passes; no-reader entries; partial logs; sibling switch conflation.
- **Clean door:** sensitive dark rows never raised; fail-open lint in CI; rare rows unable to graduate; harmed priority; requires parent reading; revert false alarms.

## Experience fit

Source: the Gap Fixes Go Live process (topic 154539), whose aim is that fixes built for known gaps are not left in practice and forgotten, measured by forgotten fixes held at zero. Contrasting cases checked: a practice fix recording nothing (now caught), a fix silent only on a standby (shown on the pool board, read weekly by Gap Fixes), two features with the same symptom (handled the same, own key), a rare fix with a broken writer (stated limit, sweep backstop). Evidence limits: whether dispositions happen within two sweeps is unknown until release. No approval surface.

## Convergence verdict

Converged at round 6, the Tier 2 cap. The final round's internal reviewers found no design issue except one one-line definition (fixed); the external reviewers' remaining points were local and fixed in passing or are listed under Left behind with reasons, none touching safety, security or data loss. The spec is ready to approve and build.
