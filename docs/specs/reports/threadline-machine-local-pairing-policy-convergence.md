# Convergence Report — Threadline machine-local pairing policy

related-work-review-sha256: 3c29e053903d54dbf6dbf49b2cebae7bbcd8cc07855f4032455bd6d364f70397

## Cross-model review: codex-cli (direct)

The spec-converge cross-model wrapper returned `degraded: timeout` for codex in rounds 1-2. The cause was found during this review: `codex exec` waits for standard input unless it is closed. It is tracked as CMT-3104. From round 3 on, codex was run directly (`codex exec --skip-git-repo-check -s read-only ... < /dev/null`) in an empty scratch folder holding only the spec. Every direct run succeeded. Round 20 returned `none`.

## ELI10 Overview

Some of Echo's computers should never pair with other agents or hold Echo's relay connection. Today that is only a settings switch, and anything with the server's password can flip a setting back. This change puts a small lock file on those computers, written by the machine's owner outside the server. While it is there, the server refuses to pair, refuses to raise trust, refuses to open the relay, and refuses to install any version that lacks the lock. Removing the lock needs a matching written unenrollment, and the server records every change so an old lock or an old unenrollment cannot be replayed. Computers without the lock behave exactly as today.

## Original vs Converged

The first draft relied on a single state file and a lock file for writers. Twenty rounds changed it substantially:
- writers now commit numbered versions with a hard-link compare-and-swap; a linked version is final, and only a legal head is finalized, so a planted file is refused as forged;
- the downgrade guard became a chain, checked inside the one install step every path goes through, and requires a capability marker, not just a version number;
- the supervisor's fallback restores only a capability-carrying predecessor; otherwise it holds the server and raises a security-class incident through the lifeline, checked before every spawn (Identity 2f9b7d0f rejected a config-only fallback in round 21);
- replication catch-up was taken out of scope: a committed flag keeps the relay off and pauses grants until the full resync designed under CMT-3098; today pin replication is off, so the flag cannot be set;
- enrollment changes only the listener; the update setting is untouched so security updates keep flowing.

## Iteration Summary

| Iteration | Reviewer(s) | Verdict | Material findings | Spec changes |
|-----------|-------------|---------|-------------------|--------------|
| 1-2 | six internal reviewers; gate; codex via wrapper | MAJOR | many | first full design: host files, observation, enforcement points |
| 3 | six internal; gate; codex direct | MAJOR | lock-file races | lock-file design replaced |
| 4 | six internal; gate; codex direct | MAJOR | evaluation order, latch | evaluation steps rewritten; latch first |
| 5-6 | six internal; gate; codex direct | MAJOR | serialization, daemon | link compare-and-swap; in-process daemon restart; inbound not gated |
| 7 | six internal; gate; codex direct | MAJOR | config-off broke trust manager; autoApply fence | listener-only enrollment |
| 8 | six internal; gate; codex direct | MAJOR | guard slot, supervisor stranding, replay | guard chain; supervisor config-only path |
| 9 | six internal; gate; codex direct | MAJOR | install paths skip guard; version unlink race | check inside applySelectedUpdate; isolated reconciliation |
| 10 | four internal; gate; codex direct | MINOR | reconciliation races | final versions; finalized heads; set* slots |
| 11-15 | codex direct | MINOR | replication edges | reconciliation removed; committed catch-up flag; capability marker |
| 16-19 | three internal; codex direct | MINOR | supervisor env and ordering; forged head; retention | config before promotion; env stripped every spawn; legal-head finalize; gap sets flag |
| 20 | security, scalability confirm; gate; codex direct | CLEAN | 0 | LOW wording only |
| 21 | Identity disposition 2f9b7d0f; codex direct | MINOR | 1 (Identity: reject config-only fallback) | supervisor holds and raises an incident; coverage claim gated on probes and deployed readback |
| 22-24 | codex direct | MINOR | predicate mismatch, recovery order, restore on unrestricted hosts | one fail-closed predicate; capable install before unenrollment; ordered rollback; unrestricted hosts restore as today |
| 25 | codex direct | CLEAN | 0 | restricted defined once for restore, spawn, guards and rollback |
| 26-33 | build-time reconciliation: independent code review, second-pass reviewer, codex direct | MINOR then CLEAN | wording only (no new HIGH) | design text aligned with the build: nine-version pruning, refused control op dropped not replied, SDK default predicate, RegistryRestClient as named second opener, boot-script stricter hold, re-read-per-pass replication until CMT-3098, highest-seq witness, resume never opens a second socket |

- Round 1-2: Standards-Conformance Gate: ran; cross-model: codex-cli degraded: timeout (CMT-3104)
- Round 3: Standards-Conformance Gate: ran (11 flags); cross-model: codex-cli ran directly
- Round 4: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly
- Round 5-6: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly
- Round 7: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly
- Round 8: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly
- Round 9: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly
- Round 10: Standards-Conformance Gate: ran (11 flags); cross-model: codex-cli ran directly
- Round 11-15: Standards-Conformance Gate: not re-run (no material change to standards surface); cross-model: codex-cli ran directly
- Round 16-19: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly
- Round 20: Standards-Conformance Gate: ran (10 flags); cross-model: codex-cli ran directly: none
- Round 21: Standards-Conformance Gate: not re-run (supervisor passage only); cross-model: codex-cli ran directly
- Round 22-24: Standards-Conformance Gate: not re-run (supervisor passage only); cross-model: codex-cli ran directly
- Round 25: Standards-Conformance Gate: not re-run (supervisor passage only); cross-model: codex-cli ran directly: none
- Round 26-33: Standards-Conformance Gate: not re-run (implementation notes and wording only); cross-model: codex-cli ran directly: none (round 33)

## Full Findings Catalog (by theme)

- **Serialization and history:** lock-file races, unlink of a used version, invalid head fallback, audit finalize race, planted head. All fixed by numbered versions, final links, finalized heads, legal-head check, keyed committed lines.
- **Downgrade:** single guard slot overwritten by antigravity wiring; install paths skipping the guard; version number as false proof; supervisor restore. Fixed by chain, check in applySelectedUpdate, capability marker, config-before-promotion with env stripping on every spawn.
- **Replication:** replay restoring revoked grants; unreplayed skip cleared; retention loss. Fixed by removing replay and gating on a committed catch-up flag enforced at runtime.
- **Daemon and relay:** launchd-dependent exit; inbound gating losing messages; established sockets left open. Fixed by in-process restart, inbound left ungated, never-acquire with teardown.

## Experience fit

Source: the operator's own goal for these hosts, carried by Identity's acceptance list and the Chief's interim conditions (55e50c3b): the machines must never pair or hold the relay, and the gap must never be silent. The ordinary journey for the operator is unchanged: no new asks, no phone steps; enrollment and unenrollment are run by Stewardship under a GO citing Identity. Contrasting case: if a locked machine becomes lease holder, other agents cannot reach Echo until the Studio is back in charge; a plain-words warning goes up on the first tick and the relay returns by itself, and the Chief accepted that cost. Evidence limit: this is design review only; the test-agent run and the 14-day graduation check provide the live evidence.

## Standards-Conformance Gate dispositions

Recurring signal-only flags were ruled or accepted: Self-Heal Before Notify (Chief ruling, first-tick notice); Maturation fleet criteria (opt-in per host by design; graduation criterion stated); Security Fixes Keep the Experience Whole (Identity ruling); Owner Approves trade-offs (procedural authority: Stewardship under Identity's GO); Judgment Within Floors (backoff classified judgment-candidate with floor and arbiter); daemon lease displacement (stated limit, instar#2122); Structure beats Willpower on the supervisor path (resolved in round 21: the supervisor holds instead of running an older build); Verify the State on the capability marker (a branch carrying the marker but not the code is contrived; the marker ships only with this code); Bounded Blast Radius on the audit (retired set built once at boot, transitions at operator pace); A Safeguard Must Leave a Benefit (flag cannot be set while pin replication is off).

## Convergence verdict

Converged at round 25, re-confirmed at round 33 after the build reconciled the design text with the code (codex: none): no HIGH or MEDIUM findings from any internal reviewer or from codex. Decision-completeness was clean at round 8 (16 frontloaded, 0 cheap, 1 contested-cleared, 0 open) and no later change added a decision point needing the operator. Identity gave conditional security concurrence (2f9b7d0f) for implementation and contained validation, accepted the same-user stopped-server erasure as an out-of-scope privileged residual provided active paths fail closed and tamper evidence is tested, and holds enrollment until the downgrade path, rollback and upgrade probes and the deployed readback pass; gap (c) closes at the Thursday 10 December review (CMT-3098).
