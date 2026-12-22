# Convergence Report — A slower final check for a completed peer run

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

Both Codex CLI and Claude Code returned timeout in each of the four rounds. Neither provided a verdict. Three independent internal reviewers covered six perspectives each round. Operations separately reviewed the implementation.

## ELI10 Overview

A worker has finished its tests. The computer collecting the result can give GitHub more time to answer while it checks other work. An old reply cannot count for a new request.

## Original vs Converged

The first design timed out the poll and allowed another command. The revised design tracks the command separately, keeps the address used for the result request, and requires direct child exit. Once the deadline passes, a confirmed exit frees the number even if the output callback never arrives.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
| --- | --- | --- | --- | --- |
| 1 | Security, adversarial, integration, scalability, decisions, lessons | 3 | 0 | Bind the original endpoint, reserve the command and explain the timing choice. |
| 2 | Adversarial, decisions, lessons, integration, scalability | 1 | 0 | Release on confirmed exit and expiry without relying on output. |
| 3 | Integration and scalability checked alarm coverage | 0 | 2 | Existing evidence answered the alarm question. The validator required a maturation plan. |
| 4 | Review of the maturation plan | 0 | 3 | None. |

1. Standards-Conformance Gate: ran (2 flags). Review 5bbb2827 checked 111 standards.
2. Standards-Conformance Gate: ran (3 flags). Review 4d016e9c checked 111 standards.
3. Standards-Conformance Gate: ran (3 flags). Review bd70ebf6 checked 111 standards.

4. Standards-Conformance Gate: ran (3 flags). Review fd40c19c checked 111 standards.

## Proportion

Tier 2 covers two source files and two test files. The review used four of six rounds.

## Left behind

- The timing allowance has no measured recovery rate. Compare completion timeouts and actual imports before claiming savings.
- Alarm coverage is per oldest entry and interrupted entries. There is no individual repeating alert for every blocked number. An unknown exit keeps its number reserved.

- Count unmatched timeouts and their ages as well as matched imports.
- Check overlap through concurrency tests. A duplicate means concurrent completion commands for one number in one service instance.
- The screen is a selected test run. Issued merge types means checking TypeScript on the actual candidate merged with current main.

## Full Findings Catalog

### Round 1

- High, security. Looking up the endpoint after fetching a result could miss a configuration change on legacy markers. Pass the original peer through both reads and test replacement during each.
- High, adversarial and scalability. Poll expiry could leave a command alive and start another. Reserve the number across polls, including replacement attempts, and use an identity check on release.
- Medium, integration. The test adapter alone could conceal a wiring regression. Exercise the ordinary adapter and all three production lifecycle files, covering stacked changes and restart. Multi-machine review found no protocol change.
- Medium, decisions and lessons. A measured response range cannot mandate 45 seconds. The fixed wait is an engineering choice within a bounded read. Preserve the earlier six-second shared wait and make single ownership explicit. A 46-second answer expires. The next poll obtains fresh evidence.

### Round 2

- High, adversarial, integration, scalability and lessons. An exited command could retain its number forever if output never arrived. Replace manual recovery with automatic settlement after both exit and expiry. Exercise each order and ignore late output. This also answers the manual-work flag.
- Security found no new identity risk. Decisions found no operator choice. The timing challenge remains a measurement caveat. Automatic settlement addresses the objection to holding a number after exit.

### Round 3

- Security and adversarial reviewers confirmed that successful import requires the existing signature checks and that timeout cannot release a live command. No design issue remains.
- Integration and scalability queried silent waiting. The existing checkStarved runs before polling, records elapsed time for the oldest eligible entry, persists the alert and invokes onStarved. The timeout audit identifies the attempt. Operations independently exercised spawn failure, real exit and missing output. The test suite covers a successful fresh poll.
- Decisions and lessons reviewed the three flags concerning the time budget, one-command rule and intake progress. A single number cannot borrow another slot on uncertain exit. Verified exit plus expiry removes the output dependency. The existing alarm covers the oldest wait. Six seconds preserves shared progress. Forty-five seconds allows an observed 38-second response while bounding the decision. Five invariants, zero judgment candidates, zero frontloaded choices, zero cheap tags and zero contested tags cleared.
- The available experience evidence is a delayed import on a slow connection. A finished run still requires signed verification. The service cannot promise that a connection will respond in time.

### Round 4

The structural checker required explicit rollout criteria. The new maturation plan specifies the test stages, evidence and empty-sample rule. Security and adversarial reviewers confirmed the trust rules and advised counting unmatched attempts. Integration and scalability confirmed the process boundary and distinguished testing for overlap from counting imports. Decisions and lessons confirmed all zero decision counts, the provisional wait and the existing oldest-entry alarm. The same three standards challenges received the same dispositions as round 3. All three wording observations are recorded above.

## Convergence verdict

Converged at round 4 with five precision limits recorded above. The internal review found no further design change. External reviews timed out. This review confers no deployment permission.

related-work-review-sha256: 6a39768fa16a883e0037c7ebbe14d2688497c2b03667c5a809f3f8b2cb8035dd
