# Convergence Report — timedSync: name slow synchronous work inside the server

related-work-review-sha256: 21abe2e2d0b279ab26e430492d92aacd981bac57d26b06f489a9865f284daf02

## Cross-model review: codex-cli:gpt-6.2-astra

It ran in every round (1 to 6 and one confirm round), through the agent's own Codex CLI on the Studio, with nothing cut. **Its verdict was SERIOUS ISSUES in every one, the last included.** Each round's design findings were folded except the three of the confirm round, which are in "Left behind" with the wording points. The spec converged by the round cap, not by a clean Codex round. Both internal readers were clean in rounds 6 and the confirm round.

## ELI10 Overview

A server does one thing at a time. When its own code reads or saves a large file slowly, everything waits, and until now only slow helper programs left a line saying so. This wraps eighteen places in a small timer that gives back exactly what the work gives back, and writes one line when the work took a quarter of a second or more.

It also repairs the recorder it builds on: an empty log could mean no slow work, a log that could not be written, or a recorder that never started. Now each start leaves a line, failures are counted and said once, and the file, the queue and the rate are bounded on every path of one server; two servers sharing a log can each pass the file's limit by one line.

The tradeoff is a small cost on every call to those places. It is gated before merge and has not been measured yet.

## Original vs Converged

Originally this was declared a small change: a timer around eighteen calls. Review found that the recorder underneath could stay silent, hold lines without limit behind a hung disk, reread a growing file on the loop it diagnoses, and, in a draft of its own fix, end the server through a failing warning. Converged: size rotation instead of trimming; limits per kind for rate and waiting lines; start line, fault and drop counts; process number and end time on every line; the timer in a file that imports nothing, so recorder edits do not change the test line's verifier version; names made at run time kept out of the log; "named" means a call overlapped a freeze, with the cause recorded apart; a defined cost gate; a graduation rule that cannot pass on expired evidence.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| 1 | internal (six lenses), Codex | 14 internal, overlapping, and 4 Codex | - | limits, visible failures, evidence per site, three test tiers, cost gate |
| 2 | internal, Codex | 10 and 4 | - | guarded warnings, related work, maturation plan, bounded names |
| 3 | internal, Codex | 2 and 3 | - | size rotation replaces trim, admission before stack, first-day graduation record |
| 4 | internal, Codex | 2 and 3 | - | leaf module, per-kind waiting limit, process number, counts that cannot be lost |
| 5 | internal, Codex | 1 and 4 | - | bench on built files, drops counted on failed writes, guarded discovery, wider related work |
| 6 | Codex | 0 and 3 | - | place taken before the stack, non-text stack keeps its line, named is not caused |
| confirm | Codex | 0 and 3 | 3 design, and wording points | none |

The confirm round was one past the Tier 2 cap of six, on the difference only, allowed by the Chief of Staff (message 6487929e). Its tree was compiled and its focused tests run first: e41fe8ad477412eed12ab4b258b9546a4c6535c7, tsc exit 0, unit 46, integration 9, e2e 2. Both internal readers CONCUR at Tier 2 on that tree. Standards-Conformance Gate: ran in round 1 (7 flags: pending lines unbounded, writes without a brake, three on fixed numbers, capacity drops, maturation; each folded or answered in the spec); not run in rounds 2 to 6 and the confirm round, an omission by the author; run on the final text on 30 November, 8 flags, listed under Left behind.

## Experience fit

Source: CMT-2098, a Chief of Staff relay. Ordinary journey: a server freezes, a person reads the log, a place is named or the log says why it cannot be. Contrasting cases: a freeze that ends in a kill, an unlabelled place, an expired line; each is stated. No approval or trust surface.

## Proportion

Tier 2 by the risk floor (Telegram adapter and token ledger files): 27 files, 1,368 lines added, 581 of them tests. Seven rounds against a cap of six. ⚠ High for a diagnostic; most of it went to faults of the recorder it extends.

## Left behind

Accepted at the cap by the Chief of Staff (message 1ab97184), from Codex's confirm round, none about safety, security or data loss. The Chief asked for the reading notes on CMT-2098; that record has no note field and its work card refuses notes until the owner approves it, so they stand on CMT-2103, which does not close when the pull request opens and also carries the graduation record:

1. **Graduation has no class for a freeze when the log never existed (a hung first append).** Accepted: such a freeze is read as "coverage unknown", which counts with the expired ones and proves nothing. A reading instruction, recorded on CMT-2103 for the awareness note's next edit.
2. **A line's start is `at` minus `ms`, from two clocks, so a wall-clock step during the call can move it across a freeze.** Accepted: where the system log shows a clock step inside the interval, the overlap is read as indeterminate. A reading instruction, recorded on CMT-2103 in the same way.
3. **HostTestRunnerSemaphore.status() is emitted as `any`.** Noted as overstated: only the emitted declaration changes; callers inside the repository compile against the source, where `ReturnType` of the private body is the real type, and the class is not exported from the package. Read, not tested by a negative compile.

Wording and test points left: the reuse sentence should name #4158's async_hooks window as what was measured; the release note's "code that held it"; the `dropped` comment omits "a record that could not be made"; the side-effects second-pass section stops at round 3; a reentrant-formatter test has a narrow timing window (one close) and is listed under Unit; `kind` is an unused writer argument; two long-tail counting cases (a throwing wall clock, a stack that runs out after hand-over); related work could also be searched for "span timing"; the log has no retention entry in state-coherence-registry.json (inherited from #4159); the graduation re-date sits on a commitment, while the Maturation Path standard (d, h) makes the ladder entry the record; the ladder entry has `flag: null` although the setting exists; a reader should count #4122's use of sleep-detector drift once.

Standards-Conformance Gate on the final text (signal only), 8 flags, each with the author's answer:

- *Judgment Within Floors* (400 ns gate): kept. It is a release bound for a diagnostic, not a limit on an agent's action; the basis is in the spec's Cost section.
- *A Safeguard Must Leave a Benefit* (60 a minute, 200 waiting, 512 KB not derived): left. Each drop is counted; the first weeks' `dropped` counts are the evidence for changing them.
- *Verify the State* (a person-like run-time name passes the shape filter): left, disclosed in the spec's Privacy section as the residual.
- *Maturation Path* (no test agent, development and fleet together): the spec states this and gives its reason; the Chief of Staff's close (1ab97184) was given on the spec that states it.
- *Observation Needs Structure* (no reader of the log): left; the graduation record on CMT-2098 is the structure, and a person or agent keeps it.
- *No Unbounded Loops* and *Capacity Safety* (a failing disk is retried once per admitted line, with no backoff): left. At most 120 attempts a minute, each bounded, none queued beyond 400 lines, counted, said once.
- *Recall by Meaning* (related work searched by words): left, disclosed as partial where it was.

Precondition to merge, not left behind: the 400 ns cost gate, measured on the built files of the commit that merges.

## Full Findings Catalog

Codex's outputs, whole, per round: `timed-sync.r1.out` to `r7.out` with their hash files, in the author's handoff folder `.instar/state/handoffs/specs-30nov/` on the Laptop. The internal readers' reports are in the author's session record. Counts and resolutions are in the Iteration Summary and the spec's own text; every design finding of rounds 1 to 6 was folded.

## Convergence verdict

Converged at the round cap by the recorded rule, with three design findings accepted and named above. Ready to approve and build; merge waits for the cost gate, the test line's full run and Engine's review.
