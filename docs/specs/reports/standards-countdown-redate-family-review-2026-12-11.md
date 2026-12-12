# Standards family delta review: the 21 December countdowns move to two dates in 2027 (2026-12-11)

## Scope and authority

`docs/STANDARDS-REGISTRY.md` carried 43 countdown dates of `2026-12-21`. On 22 December 00:00 UTC 42 of them (the ones the check counts, see below) would have failed `scripts/lint-documented-only-countdown.mjs`, which runs in the commit hook and in CI, so every commit and every pull request in the project would have stopped at once.

This change moves those dates. It closes no countdown and rewords no standard.

The split and the terms were set by the Chief of Staff. That is an instruction to draft, not the approval. The approval is the owner's approving review on the pull request, on its exact final commit. `.github/CODEOWNERS` assigns the registry to him, and `scripts/standards-direction-guard.mjs` refuses each of the 34 changed articles until that review exists. It has not been given yet, and nothing here claims it has.

*No Deferrals* requires that a re-date carry a recorded reason. This report is that record.

## The delta, measured

The candidate registry equals its base (main `89f84bf40a`) after 43 date-token replacements on 41 lines. No `2026-12-21` token remains. The base holds no `2027-03-22` or `2027-04-19` token, so replacing both new dates with `2026-12-21` in the changed lines gives back the base lines byte for byte. That was run and it matched.

No article text, tracker id, enforcement claim, reference, family membership or heading changed.

The countdown check counts 42 of the 43 tokens (4 article countdowns and 38 sub-obligation countdowns). The other one, `STD-SUBCOUNTDOWN-archiving-never-deletes`, sits in an article that does not contain the words the check looks for, so the check does not count it. It shares a line with its article's countdown and moves with it. The one countdown already dated `2027-02-26` (`STD-SUBCOUNTDOWN-backreference-completion`) is not touched and is now the soonest date in the registry. The check's own clean line names `2027-03-22` as soonest, because that line ranks article countdowns only.

## The two dates and the rule that splits them

The rule is by family, so that related standards share a date.

**`2027-03-22`: The Substrate, Shipping, and the registry's own closing sections (22 tokens; the check counts 21).**

| Tracker | Where |
|---|---|
| `STD-SUBCOUNTDOWN-deep-property-guards` | The Substrate, family introduction |
| `STD-SUBCOUNTDOWN-substrate-membership` | The Substrate, family introduction |
| `STD-COUNTDOWN-threshold-of-importance` | The Body and the Mind |
| `STD-SUBCOUNTDOWN-exact-list-entry-validation` | Structure Decides Alone Only on an Exact Match |
| `STD-COUNTDOWN-archiving-never-deletes` | Archiving May Never Mean Deleting |
| `STD-SUBCOUNTDOWN-archiving-never-deletes` | Archiving May Never Mean Deleting (not counted by the check) |
| `STD-COUNTDOWN-close-the-loop` | Close the Loop |
| `STD-SUBCOUNTDOWN-observation-duty-enumeration` | Observation Needs Structure |
| `STD-SUBCOUNTDOWN-unadvertised-recall` | Recall Over Our Own Material Is by Meaning, Not by Word-Match |
| `STD-SUBCOUNTDOWN-measure-certify-ratchet` | Verify the State, Not Its Symbol |
| `STD-SUBCOUNTDOWN-adhoc-dispatch` | A Dispatch Supplies the Question and Withholds the Answer |
| `STD-COUNTDOWN-session-input-principal` | Session Input Is a Principal |
| `STD-SUBCOUNTDOWN-deferral-lifecycle` | No Deferrals |
| `STD-SUBCOUNTDOWN-maturation-h-awake` | Maturation Path |
| `STD-SUBCOUNTDOWN-maturation-bcd` | Maturation Path |
| `STD-SUBCOUNTDOWN-validator-independence` | Side-Effects Review Gate |
| `STD-SUBCOUNTDOWN-token-audit-placement` | Token-Audit Completeness |
| `STD-SUBCOUNTDOWN-cannot-surface-governance` | Token-Audit Completeness |
| `STD-SUBCOUNTDOWN-fix-classification` | User-Facing Fixes Ship Live |
| `STD-SUBCOUNTDOWN-judgment-call-rating` | section "Paperwork gates become behaviour checks" |
| `STD-SUBCOUNTDOWN-residual-collision-log` | section "When two articles collide and nothing settles it" |
| `STD-SUBCOUNTDOWN-pending-ratification-force` | section "How a new standard joins this registry" |

**`2027-04-19`: Building (21 tokens; the check counts 21).**

| Tracker | Article |
|---|---|
| `STD-SUBCOUNTDOWN-single-provider-floor` | Framework-Agnostic |
| `STD-SUBCOUNTDOWN-engine-parity-offsurface` | Framework-Agnostic |
| `STD-SUBCOUNTDOWN-multi-machine-survivability` | An Instar Agent Is Always a Multi-Machine Entity |
| `STD-SUBCOUNTDOWN-cross-store-audit` | Cross-Store Coherence Is an Invariant |
| `STD-SUBCOUNTDOWN-scope-significance` | Testing Integrity |
| `STD-SUBCOUNTDOWN-between-gate-greenness` | Zero-Failure |
| `STD-SUBCOUNTDOWN-scope-criticality` | LLM-Supervised Execution |
| `STD-SUBCOUNTDOWN-metrics-universality` | Observability |
| `STD-SUBCOUNTDOWN-llm-funnel-bypass` | Observable Intelligence |
| `STD-SUBCOUNTDOWN-runtime-probe-generalization` | Runtime End-to-End Proof |
| `STD-SUBCOUNTDOWN-traceability-failopen-record` | Constitutional Traceability |
| `STD-SUBCOUNTDOWN-friction-is-a-spec` | Friction Is a Spec |
| `STD-SUBCOUNTDOWN-inefficiency-instinct` | Notice + Solve Inefficiencies |
| `STD-SUBCOUNTDOWN-per-item-routing-retirement` | Notices Route to the Alerts Topic, Never a New One |
| `STD-SUBCOUNTDOWN-silent-by-default-emitters` | Conservative Outbound: Act, Don't Notify |
| `STD-SUBCOUNTDOWN-loop-safety-audit` | No Unbounded Loops |
| `STD-SUBCOUNTDOWN-doorway-scan-liveness` | Keep the Doorway/Model Map Current |
| `STD-SUBCOUNTDOWN-self-action-funnel` | Capacity Safety |
| `STD-SUBCOUNTDOWN-undeclared-user-surface` | Live-User-Channel Proof Before Done |
| `STD-SUBCOUNTDOWN-audit-never-started` | Iterative Audit to Convergence |
| `STD-SUBCOUNTDOWN-cross-family-parentage` | A Decision That Can Block Must Live Where the Checks Can See It |

The three article countdowns on the check's must-carry list (*Session Input Is a Principal*, *Close the Loop*, *The Body and the Mind*) stay as countdowns.

## The four countdowns with a merged guard: read, and not closed

The terms allowed a closure only where the guard is on main, its code was read, and it does what the registry sentence says, with any doubt resolved toward a new date. All four guards were read on main `89f84bf40a`. Each one leaves a doubt, so all four are re-dated.

1. **`STD-SUBCOUNTDOWN-audit-never-started`.** The registry says "nothing makes an audit RUN — a sweep that is simply never started satisfies no check". `scripts/lint-required-audits.mjs` reads `docs/audits/required-audits.json` and names each listed audit that never started or is overdue (lines 152 to 160 and 208 to 222). By design it exits 0 on a lapse (header lines 27 to 32). Run on this tree it reports "7 required audit(s); 5 lapsed (reported, not failed)", three of them never started. So a listed audit that never starts is named but still fails no check, and nothing makes it run. The register also describes itself as a "PROPOSED seed list, pending the Chief of Staff's confirmation on 2026-11-30", a date already past, and its spec is marked draft.
2. **`STD-SUBCOUNTDOWN-fix-classification`.** The registry owes "a classification with an owner and a challenge path". `scripts/lib/change-class.mjs` requires one declared class on every pull request (`parseDeclaration`, lines 123 to 160) and refuses a correction or a challenged pull request that changes the switched-off set (`judgeClass`, lines 208 to 256). `scripts/safe-merge.mjs` runs it at merge (lines 1332 to 1374). The mechanism is real. But its own spec (`docs/specs/fix-classification.md`, Rollout) says the registry change replaces the sentence with the mechanism and its stated limits, says three things in plain words, and puts one question to the owner (the internal-tool marker line). Removing only the sentence would leave the article still saying "nothing governs the classification this exception turns on", followed by an "Until it does" with nothing before it. Closing it honestly needs new wording, and this change rewords nothing. The spec planned that replacement for "the single registry PR for the 21 Dec cliff". This pull request is the one that answers the cliff, and it puts the planned replacement off to a later, separate registry change.
3. **`STD-SUBCOUNTDOWN-per-item-routing-retirement`.** The registry says "nothing prevents a new install from selecting the legacy mode, and nothing dates its removal". `src/messaging/attentionRoutingMode.ts` dates the removal (`PER_ITEM_ROUTING_REMOVED_ON = '2027-03-01'`, line 16) and ignores the mode from that date (lines 30 to 37). `tests/unit/per-item-routing-retirement.test.ts` pins every quoted `per-item` in `src/` and `scripts/` so no shipped code selects it (lines 42 to 69). The second half of the sentence is met. The first is not yet: the module's own header says "A person can still set it by hand before the date; that only logs the warning." The sentence also sits inside the article's Rule field. Its new date, 19 April 2027, falls after the mode stops working, when both halves will hold.
4. **`STD-SUBCOUNTDOWN-silent-by-default-emitters`.** The registry says "nothing checks a new emitter's default at build time". `tests/unit/notification-silent-by-default-ratchet.test.ts` works out every category and sender that reaches a person by default and compares them with `docs/notification-default-posture-baseline.json` (lines 23 to 91). That is a check on a new sender's default. The doubt is what "default" means on an install: the baseline's own note says it describes delivery "WHILE the Quiet by Default gate is enforcing (with the gate off or in dry run, every category is delivered)", and `src/data/feature-ladders.json` lists that gate (`notifications.selectivity`) as a ladder feature with `dryRunDefault: true`. While the gate ships in dry run, a new sender on a default install is delivered whatever the test says.

Three further countdowns have guard work that is not finished, by the pull request list read on 2026-12-11: `substrate-membership` (#4047, open), `maturation-bcd` (#4044, on hold) and `judgment-call-rating` (#4046 merged the first part; `docs/specs/judgment-call-rating.md` holds the rest). The terms give these a new date, not a closure. The pull request states are not in this repository, and the independent reader did not check them.

## Families and retained audit lineage

- **The Substrate**: 12 dates. Current area digest `46db8d629bc4b3e610c495ff7b273ebcfa200e2e1ba3efa2893f8316daa9832a`.
- **Building**: 21 dates. Current area digest `0cb98bc00245fbb29647dc87839a139f9c7e23233717b460709c70275a049b32`.
- **Shipping**: 7 dates. Current area digest `a58b0d04789ce6ed35dbd71d32466d4ea2df2fc7aa88d9df9c15186ead4bc22c`.
- **Interaction, The Root, The Fractal**: unchanged, and they keep their existing audit records. The three dates in the registry's closing sections sit outside every family's digest: no fourth family record went stale.
- The six-family area model is unchanged, so its record stays current.

This is a review of a date-only delta on top of texts already accepted, not a new whole-family audit. Floors are kept exactly as recorded: Building 34/40, The Substrate 16/26, Shipping 5/7. No rebaseline is used.

## Finding and resolution

The date change made three content-bound family audit records stale, and `standards-coverage --check` said so. They are re-recorded through the existing recorder (`standards-coverage.mjs --record-area-audit`), with floors, family membership and the other three records untouched. No test expectation is edited.

## What this costs

Nothing is safer after this change. Twenty-two dates come due again on 22 March 2027 and twenty-one on 19 April 2027, and each date will stop every commit in the same way if nothing is done before it.

This is not the first move. The September reviews (`standards-deadline-family-review-2026-09-22.md` and `-09-22b.md`) moved 41 dates to 21 December in two changes, and the second one said a third re-date "should be read as a pattern rather than an incident, and answered by building one of the two guards instead". That sentence is the agent's own, not a rule, but it deserves a straight answer, and the answer is no. The two guards it meant are the one that decides whether a store deletes agent memory and the one that decides whether a design survives the loss of every peer. Neither was built. Four other guards were built and merged since September, and none of them yet closes its countdown, for the reasons above. The registry text for those four is the next piece of work, and it needs wording the owner approves.

The split removes the single cliff. It leaves two smaller ones, and one earlier date of 26 February 2027.

## Independent acceptance

A reader who did not write this report re-derived its claims from the repository, read-only, on the uncommitted tree at base `89f84bf40a`. It concurred on the measured delta (41 lines, 43 tokens, the byte-for-byte reversal), both tables and their counts, the family rule with no exception, the untouched 26 February date, the three must-carry articles, every quotation and line range in the four guard readings, the three digests and floors, the 34 direction-guard refusals, and that nothing in the guard, the check or `.github/CODEOWNERS` asks for more than the owner's approving review.

It judged the doubt real for all four merged guards, and called `silent-by-default-emitters` the weakest case: the test does check a new sender's default, so the doubt rests on the gate shipping in dry run, and a new date there is "defensible but on the cautious side".

It raised six findings, all applied above before acceptance:

1. "Every one" of the 43 would have failed: 42 would, since the check does not count one.
2. The check's own "soonest" line shows 22 March and needed explaining beside the 26 February date.
3. The register's status line was quoted short of its date, which is already past.
4. The fix-classification spec planned its registry text for the pull request that answers this cliff; the report now says this change puts that off.
5. The sentence about three unfinished guards had no evidence; it now names its source and says the reader did not check it.
6. The September sentence about "the two guards" was answered with four different guards; the report now says neither of the two was built.

Reviewers: `echo:claude-code-subagent`, `independent-verifier:claude-code-subagent`.
