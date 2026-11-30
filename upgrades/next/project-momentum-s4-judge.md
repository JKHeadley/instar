# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S4 of Project Momentum step 1: the judge (docs/specs/project-momentum-registry-additions.md §5). It is off by default.

- **Judgment entry points.** These are prompts and strict answer parsing (`MomentumJudgment.ts`). Every field a project wrote is fenced as untrusted data. Anything but the exact answer shape is couldn't-check, never a negative verdict.
  - Wait-judgment gives one disposition per held node: blocks, not-blocking or couldn't-check.
  - Check acceptance runs once per acceptance hash, when a node goes active. A fix's check is accepted only if it reproduces the failure, then shows it gone.
  - Done-judgment holds a floor: "done" needs a passing, server-written check result.
- **The judge service** (`MomentumJudgeService.ts`) runs on the lease holder after the wait checks:
  - judges flagged waits, and gives every new wait its first look;
  - writes quota clears with no model call;
  - asks for check acceptance and done rulings;
  - reviews self-judged verdicts once the judge can be reached again.
  It spends from the judge's 40% reserve, in fenced 10-cent blocks, on Momentum's own queue.
- **The outage recorder** (`MomentumOutageRecorder.ts`):
  - opens after 3 transport errors or timeouts in a row and closes on the first answer;
  - probes every 5 minutes, and freezes while a probe is refused for budget;
  - stops self-judged dones and keep renewals after 4 hours.
  Its state is written as an agent-wide `momentum-state` record, so an outage survives a restart or a lease move.
- **Self-judging** (`POST /work/projects/:key/momentum/self-judgments`). A project may judge itself only while an outage is open, under every §5.3 rule. Its done is provisional: it frees the project's own dependents, but never the root or another project. The judge's later ruling wins.
- **The tripwire.** If the judge's reviews disagree with more than 20% of self-judged verdicts in a week, or a reviewed done gets reopened, that judgment type drops to its fixed default. A trip is recorded, so it holds until the maturation review clears it.
- **The fold** now reads wait judgments. A node held by a wait that hasn't judged it not-blocking is not runnable, and each wait shows whether it has ended. A judgment counts only for the wait revision it judged.
- **Nodes** gain an optional `isFix` field.
- **Runtime wiring** moves from `server.ts` into `src/server/projectMomentumRuntime.ts`. That keeps the server's boot function under the compiler's control-flow analysis limit.

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that decides whether a project's wait is real and whether a step is really done. It never takes a project's word that something passed. If the judge can't be reached, a project may judge itself for a short time, under strict limits, and the judge checks those calls afterwards. It stays switched off until the rest is built and tested.

## Summary of New Capabilities

- `POST /work/projects/:key/momentum/self-judgments`: a project's own verdict while the judge is unreachable. It needs the session's bind token and an open outage. Off by default.

## Evidence

- tests/unit/MomentumJudgment.test.ts: fencing; truncation notes; strict per-node dispositions; contradiction refusal; the accept and done parse; the done floor; the neutral line.
- tests/unit/MomentumOutageRecorder.test.ts: open, close, probe, freeze, the 4-hour stop, snapshots, error classes.
- tests/unit/MomentumSelfJudge.test.ts: self-judged keep and end; done rules; the planner; the tripwire, its inputs and its persistence.
- tests/unit/MomentumJudgmentFold.test.ts and tests/unit/ProjectMomentumFold.test.ts: judgment folding; held nodes; revisions; provisional dones.
- tests/unit/MomentumJudgeService.test.ts: dispatch; first looks; quota clears; once-per-hash acceptance; the done floor; the tripwire; outage persistence and probes; review of provisional dones.
- tests/integration/project-momentum-write-routes.test.ts: the self-judgments route.
- tests/unit/project-momentum-wiring.test.ts: the runtime module wiring.
