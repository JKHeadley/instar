# Convergence Report — Three paired checks on one verifier

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

Both the external model and the separate same-family reader timed out in every round recorded here. Neither supplied an opinion. The findings below come from the internal reviews and the standards checker. They describe the design only.

## ELI10 Overview

Two changes can sometimes be checked together. The second check guesses what the files will look like once the first change is in place. A good guess can save time. A bad one can waste a whole check, so we compare the actual files with that prediction before using the second result.

The experiment has three chances. We count a chance before sending the second job, even if the computer stops answering. A repair for a known fault takes priority. If a check is slow or unsafe we stop opening pairs and let existing work finish.

## Original vs Converged

The first draft limited attempts and checked the files. Reviewers found that a second attempt might test the same files and that a delayed job might arrive after an apparently successful cancellation. We now keep the original signed records and ask for positive evidence that the previous work has finished. The design also accounts for unsuccessful predictions, lost time and repairs when deciding whether the experiment helped.

## Iteration Summary

| Round | Internal review | Design changes requested | Precision work |
|---|---|---|---|
| 1 | Security, recovery, performance, integration, decisions and lessons | Bind original proofs, reconcile delayed arrivals, enforce priority, limit prediction work, track recovery and stop the experiment safely. | Preserve all costs and exercise race boundaries. |
| 2 | Risk and integration rechecks, standards and lessons | Document authority, remove permanent exclusion after recovery and specify the path to rollout. | Show examples before and after a release. |
| 3 | Integration, decisions and lessons | Distinguish repair announcements from labels, reconcile missed timings and judge all observed outcomes. | Use the exact millisecond comparison. |
| 4 | Lessons and decision review | Preserve evidence of eligibility and distinguish the second landing report from the proof hold. Assign maturation to recurring model review. | Keep the original decisions in a private record. |
| 5 | All internal perspectives | No design changes requested. | Include missing permission and independent landing delay controls. |

Round 1. Standards-Conformance Gate: ran (7 flags). The checker read 7,893 characters against 111 standards. The checker confirmed the parent principle.

Round 2. Standards-Conformance Gate: ran (5 flags). The checker read 17,474 characters against 111 standards. The checker confirmed the parent principle.

Round 3. Standards-Conformance Gate: ran (4 flags). The checker read 19,556 characters against 111 standards. The checker confirmed the parent principle.

Round 4. Standards-Conformance Gate: ran (4 flags). The checker read 20,711 characters against 111 standards. The checker confirmed the parent principle.

Round 5. Standards-Conformance Gate: ran (2 flags). The checker read 22,202 characters against 111 standards. The checker confirmed the parent principle.

## Proportion

Tier 2. The latest draft has 238 lines including related work. The review used 5 of six available rounds.

## Left behind

- The fraction of eligible openings and the actual improvement remain unknown. Only an approved measurement can answer either question.
- The external reviewers returned no findings because both timed out.
- Implementation still needs proofs for delayed arrival, a failed cancellation write, a crash between writes, priority changes and proof substitution.
- The claim check is a snapshot. Recheck coordinator and wiring edits against the base selected for the build.

## Full Findings Catalog

### Round 1

- **Security, design.** A successful check of the same tree can belong to a different attempt. Persist both signed results and compare their attempts, request digests, keys, parents and exact trees under the merge hold and through the final handoff. Exclude the release bridge, stale preview and cache substitutions.
- **Adversarial recovery, design.** A crash between the durable reservation and send marker, a delayed request and a lost response each leave different evidence. Spend before transport. Preserve uncertainty and require affirmative terminal or durable cancellation evidence plus vacancy. An empty slot or cancellation boolean alone is insufficient.
- **Scalability, design.** A paused or exhausted trial might predict work repeatedly. Check before prediction and again at dispatch, use bounded ordinary polling and combine repeated reasons.
- **Integration, design.** The first accepted job is the point at which prediction becomes possible. Start it through the ordinary path. Persist each request before its own transport and include previously prepared children when priority changes.
- **Decisions and lessons, design.** Record a durable stop and define who judges repairs. Preserve unresolved fallback beyond queue replacement. Require a single ordinary attempt instead of assigning guilt to a predicted failure. Bound head exclusion by settlement and add measurable rollout stages.
- **Standards, advisory.** Keep the three-reservation authorization and repair priority, remove permanent exclusion, record repair signals and release on acceptance or withdrawal. Keep local verification available. The nominated peer is necessary to measure peer delivery. Keep proofs private and share only under existing authority. Add a maturation plan.
- **Precision and experience.** Compare an early valid prediction with a late changed tree. Keep ordinary work possible during a trial pause. Include changed keys, lost replies, failed cancellation persistence and late queue arrivals in the implementation checks.

### Round 2

- **Security, recovery and scalability, resolved.** Both proofs, the two write boundaries and the early guards addressed the initial design findings. Preserve the proposed race checks in implementation.
- **Integration, resolved.** Both machines need matching installations and a live readback. Never restore a smaller spend count from backup. Keep uncertain work blocked until both positive exit conditions are met.
- **Standards and decisions, design.** The authorization and strict cutoff need source references. Keep the installation decision separate from a general safety limit. Ordinary parents that have settled cannot stay permanently excluded. Challenge a label veto unless specifically authorized. Require a visible deadline and rollout stages.

### Round 3

- **Security, recovery and scalability, resolved.** Identity checks and fallback remained intact. Retain controls for a repair arriving after parent acceptance, unrelated evidence and elapsed time exactly at the cutoff.
- **Integration and lessons, design.** A broader queue label cannot determine repair status by itself. Use announced repairs, current order and the permission generation. An early missing reading must pause pending reconciliation. Permanently lost timing and the strict measured threshold still stop the trial.
- **Standards and decisions, design.** Three chances do not require three perfect pairs to evaluate the evidence. Count real landings over all time including discarded attempts and recovery. Show uncertainty, delays and regressions in the existing recurring review. Make the protective checks standard for eligible hosts and require independent authority before spending capacity.

### Round 4

- **Eligibility, design.** An ordinary parent can be fully reconciled after restart, but a later sample cannot reconstruct the original simultaneous vacancy and permission generation. Document the intentionally volatile observation. Keep the existing ordinary entry checks and repair priority.
- **Independent landing reports, design.** Require worker, credit, recovery, timing and proof holds to settle. A second landing report alone cannot hold an otherwise safe opening. The first landing remains essential to provisional credit.
- **Maturation, design.** Make the existing recurring model review responsible for advancement within authorized scope. Keep wider deployment authority separate. Submit evidence even if no pair starts.
- **Attribution, precision.** Record the source excerpts privately. Require documented delegation before activation. The existing review covers dispatch rules and confers no access rights.
- **Risk and integration, resolved.** No remaining behavioral changes requested. Keep timing and repair pauses independent and check thresholds directly in milliseconds. Demonstrate late arrival and a failed tombstone write on production admission.

### Round 5

- **Timing, advisory.** A missing interval can later show a result that should have stopped further pairs. Keep new pairs paused until authoritative elapsed time is available. A reporting delay after all required dispositions settle carries no such risk.
- **Priority, advisory.** An unreadable permission during this activation prevents a reliable check of the repair pause. All routes to a second start consume the capacity reserved for a potential repair. Preserve ordinary first starts and accepted work. Installations without an activation retain their ordinary behavior.
- **Security, integration, recovery and scalability, resolved.** Keep the final permission generation check. Test both sides of the reservation boundary, loss of the initial vacancy observation, separate repair and timing pauses, delayed delivery and failed cancellation persistence. No design change requested.
- **Decision and experience review, resolved.** A repair affects the shared capacity before the second start. The short authorization cannot be expanded by retries, reboot or a review deadline. The existing recurring model review judges advancement. The installation owner must separately grant any increase in scope. The ordinary user journey requires no repeated request or manual resubmission.

## Evidence

The records below identify the exact drafts reviewed before adding any review tags. Restricted evidence remains in the private review archive.

- Round 1 draft `a832a0fac7adcb1f55108c29a4bd2f09994af84ff633b629b16595c5ddcf0d3e`, standards report `131d8358a0c8f9e15049942dbda3ad2a64b5248876a222d2163bc2b53976326f`, review evidence `evidence:pair-credit-review-a832a0fa`.

- Round 2 draft `c89da63e6d5cd2045a3beb238534edb92d81a6f06629e65235cb69b9ec3d05e9`, standards report `e2cc7ffd38252d979f6865c5f192e0fe5a9e23ae3edab9e386f27bf1e6bcfb5c`, review evidence `evidence:pair-credit-review-c89da63e`.

- Round 3 draft `b556fb28f55b6882e3b8e8e039f259bb43bb2f1a9bfc16793fcc3871715d6dd9`, standards report `9681296fa2b23cdd422ada844dbcc85af328869ad6f4f4e18d782ef0c6427d88`, review evidence `evidence:pair-credit-review-b556fb28`.

- Round 4 draft `91279e6cc4e9179fac3e544038bcab2620ac5ab99aed94ece76d95d077473159`, standards report `8e60af0c3f2d40f3b5d397aa56b0079d6030afad8c4e77e0df7fa1376a65aba3`, review evidence `evidence:pair-credit-review-91279e6c`.

- Round 5 draft `8dab7fb4ac740b11a3b506f83e232317fef6037712adfa24caa9da206b6ba17d`, standards report `14502e2d95b6e15f147e3647bc9b0d3e23f651d642da23017624f5ac6765fcff`, review evidence `evidence:pair-credit-review-8dab7fb4`.

related-work-review-sha256: 8a61cac27b2a61f8b80182a3be1201264d7cd0d58e72c4cba711b2a0d8a06580

## Convergence verdict

The internal review converged at round five. No design findings or unanswered user decisions remain. Five invariants protect admission, reservation and credit, and two decisions retain judgment about fault handling and deployment. The attribution evidence is private. The implementation controls and measurements listed above remain unverified. This report is ready for approval and grants no installation, activation or credit.
