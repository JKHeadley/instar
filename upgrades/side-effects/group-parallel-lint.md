On the Mini, waiting for each check to finish before starting the next took 59.52 and 63.51 seconds.
Run up to four independent checks at once and give the one report writer exclusive access. The same checks took 26.41 seconds this way.
Keep the build, the checks required on the merged code and the existing time limit. Leave out a new setting and any reuse of earlier results.

# Side-Effects Review — Running Independent Checks Together

**Version / slug:** `group-parallel-lint`
**Change class:** correction — corrects: observed: independent lint commands wait for each other during verification — surface: local verification of the merged tree

## What this composition holds

The local verifier still builds once before lint starts. It reads the merged package script and requires every command to pass before tests can begin. A focused run that already omits lint keeps that behavior.

## Decision points

Only the measured command text qualifies. A change to the command list or its flags selects serial execution. Up to four readers take the next command in order as each finishes. The first 48 must finish before the countdown check writes its coverage report. The final nine start only after that check passes.

The first observed failure stops new assignments. The verifier waits for started commands to settle before propagating the saved error. A later timeout cannot replace the first failure. All commands draw from the same existing build and lint deadline.

## Self-action

The verifier starts no extra check or retry. Four commands can raise temporary processor and memory use. On failure up to three other checks can already be running. The first observed error may differ from the first error in script order.

## Class-Closure Declaration

Class `unbounded-self-action` has closure `guard`. Four readers share a finite list and the existing deadline. The orchestrator tests check the concurrency ceiling, the exclusive report writer, serial fallback and draining after failure.

## Signal vs authority

Timing grants no credit. The merged tree still needs its own passing results. The command digest identifies text only. A script that starts writing files under the same name could violate independence, so changes to script behavior still need review.

## Multi-machine posture

The change applies wherever this verifier runs. The Mini had ten cores and 16 GiB of memory. Its two-worker result was 38.39 seconds. The measured gain may differ on the M5 or Studio. No machine shares a report or a checkout with another.

## Rollback cost

Revert the scheduling change and install matching verifiers. Checks return to serial order. No stored state changes. If a lint check fails only with four workers, restore serial order by reverting this change and reinstalling matching verifiers, then review the first occurrence for conflicting writes.

## Related work

The build hook already runs lint commands concurrently. Its runner uses a separate process launcher. The verifier keeps its own deadline, process tracking and failure evidence under the run steps in `docs/specs/local-verify-merge-authority.md`. The countdown command calls the coverage generator, which writes a report even in JSON mode.

## Second-pass review

**Reviewer:** Increasing Throughput independently reviewed the source twice. The final review confirmed the frozen command fixture and the preservation of the first error when another worker times out while finishing.
