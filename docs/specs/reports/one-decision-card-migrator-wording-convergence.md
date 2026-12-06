# Convergence Report — One Decision Card Tier 1: two agent-instruction asks with no exit

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier review ran through the agent's codex CLI on rounds 1 (after a retry, on the round-1-revised body), 3 and 4. Several attempts first returned "degraded: timeout" about 8 seconds in, while the Studio was CPU-saturated and the agent server was restarting (16:31). A direct provider probe worked throughout, and the retries succeeded. Round 2's external pass degraded on every attempt. Gemini was not signed in; Grok is not enabled.

related-work-review-sha256: 84f7dcb487dfdfca6ebcffe48418168911d58aa81dfc6e90adfc4b3e76275a95

## ELI10 Overview

Instar gives its agents written instructions. Two of them set up questions the person could never really answer. When the safety guard blocked a risky command, it told the agent to ask the user and run the command after a yes. Nothing listened for that yes, so the command was blocked again. And the instructions for arming the runaway-process stopper told the agent to send the person to a dashboard screen that does not exist.

This change keeps the guard exactly as strict as before and only fixes what it says. The agent is now told the truth: a yes cannot lift this block. It must not get the same damage done some other way, and it may only take a route that destroys nothing; otherwise it tells the person plainly what is blocked. The stopper instructions now say there is no screen yet, and tell the agent to check whether the stopper is armed instead of guessing.

The trade-off: the person still cannot say a real yes to these two things. That needs the shared decision card, with a proper identity check, which is the next stage of the One Decision Card project. An honest "this cannot be done from here" replaces a question that went nowhere.

## Original vs Converged

- **Originally** the spec changed three copies of the guard. Review found a fourth: the copy written when an agent is first created, which is the one new agents actually run. It is now changed too, and the tests run it.
- **Originally** the new message said "use a safer way to reach the same result". Reviewers pointed out that the guard matches words, not effects, so this pointed the agent at equivalent commands the guard would miss. The message now forbids reaching the same effect another way, including by switching the guard off or lowering the safety level.
- **Added:** a safety note every agent reads also said "ask the user". It is corrected for new agents, and existing agents get a migration step of its own. That step also reaches agents with no CLAUDE.md.
- **Added:** a second stopper sentence ("a real kill needs your PIN arm") is corrected. The agent now reads the real armed state instead of inferring it.
- **Changed:** the existing-agent fix for the stopper sentence now matches each stale instruction on its own line. An edited neighbouring sentence no longer stops it, and the passkey section's identical pointer is left alone.
- **Recorded:** the deeper problems in the code this change sits on (pattern-only blocking, no phone path to arm, the always-blocked branch handing the person a task) are named. Each is recorded on the shared-card rows with an owner, what lifts it, and a 2026-12-04 check date.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | security/adversarial, integration, decision/lessons, external (codex) | 5 | 6 | fourth guard copy; no-equivalents wording; safety.md line plus migration; "only watching" sentence; read armed state; foundation section; owner and date on deferrals |
| 2 | integration/security, decision/lessons | 2 | 4 | safety.md step moved to its own migration; forbid changing the safety level or editing the guard; constitutional article named; D-032b row |
| 3 | external (codex) | 1 | 3 | D-099 matches anchored per line, independent of neighbouring sentences |
| 4 | (converged) | 0 | 6 | one clarifying sentence on reference-layout agents |

- Standards-Conformance Gate: round 1 ran (4 flags); round 2 first attempt unavailable (server restarting, connection reset), rerun ran (8 flags); rounds 3 and 4 not re-run, because their changes were wording and matcher-scoping only and the round-2 flags were answered in the spec.
- External: round 1 degraded twice, then ok on retry; round 2 degraded on every attempt; round 3 ok on second try; round 4 ok.
- Internal reviewer model: claude-opus-5-5 subagents (session model), all rounds.

## Proportion

Tier 2 because of the PostUpdateMigrator risk floor and the Chief of Staff's ruling. The change itself is wording-sized: 5 source files, about 70 lines. Four rounds were used against a cap of 6. ⚠ Four rounds is heavy for wording. But rounds 1–3 each found a real build change, including the copy new agents actually run and a guard-bypass invitation, so the effort was earned.

## Left behind

- Gate (signal only): pattern-only blocking authority and Judgment Within Floors over-breadth → shared-card row D-032.
- Gate: no phone path to arm the stopper (Mobile-Complete) → shared-card row D-099.
- Gate: "not another way" is an instruction, not a gate; the safety level sits in a writable config → row D-032b.
- Gate: the always-blocked branch hands the person a task → row D-032b.
- Gate: recall by meaning; the open-spec search is marked partial in the related-work evidence.
- Passkey section's "point them at the dashboard" → ledger row D-100, separate change.
- Codex/Gemini shadow files never carried the stopper section; nothing to change (noted in spec).
- safety.md matcher: an identical line inside a fenced example would also match; no stock file has one.
- Stopper replacement is not global: a doubled section is fixed over two updates; instar does not add duplicates.
- Test ordering of the passkey line (cosmetic).
- Spec-converge's reviewer hides the real error behind "timeout" (classifyReviewFailure). This is an Instar bug, routed to the owning project rather than the feedback queue (memory lesson recorded).

## Full Findings Catalog

**Round 1**
- **Security/adversarial F1 (DESIGN):** init.ts inline copy missed. Resolved: changed and tested.
- **Security/adversarial F2 (DESIGN):** "same result" invites bypass. Resolved: wording forbids equivalents.
- **Security/adversarial F3–F6 (PRECISION):**
  - "nothing reads the yes" was verified true;
  - stale comments were fixed;
  - the passkey pointer was noted as D-100;
  - the stopper step was fine.
- **Integration F1 (DESIGN):** the same init.ts copy.
- **Integration F2 (DESIGN):** ContextHierarchy safety line. Resolved: changed, with a migration.
- **Integration F3 (PRECISION):** stale comments. Fixed.
- **Decision/lessons F1 (DESIGN):** the same init.ts copy.
- **Decision/lessons F2 (DESIGN):** the same "same result" wording.
- **Decision/lessons F3 (DESIGN):** the "real kill needs your PIN arm" sentence. Resolved.
- **Decision/lessons F4–F6 (PRECISION):**
  - comments;
  - deferral owner and date, now added;
  - decision-point row wording, adjusted.
- **External (codex, retry) DESIGN:** "so it stays watching" infers state. Resolved: the agent reads `arm.armed`.
- **External (codex, retry) PRECISION:**
  - whole-line safety match, done;
  - copy counts, aligned;
  - related-work D-099 search, widened.

**Round 2**
- **Integration/security F1 (DESIGN):** the safety.md step lived in a content builder. Resolved: own migration, also runs without CLAUDE.md.
- **Integration/security F2 (DESIGN):** the agent could switch the guard off. Resolved: the wording forbids it.
- **Integration/security F3 (PRECISION):** init comment. Fixed.
- **Decision/lessons (PRECISION only):**
  - safety-level bypass wording, fixed with F2;
  - rows table layout, fixed;
  - check date queued for 2026-12-04 09:00;
  - shadow files noted.
- **Gate:** 8 flags, answered as in Left behind. Constitutional parent named. Tier basis stated.

**Round 3**
- **External (codex) DESIGN:** the stale-sentence match depended on the neighbouring sentence. Resolved: per-line anchors, plus a test with an edited neighbour and an untouched passkey line.
- **External (codex) PRECISION:** describe D-099 as a missing screen or card path. Done.
- **Internal all-lens:** converged; copy-count wording fixed.

**Round 4**
- **Internal all-lens:** converged. It verified the anchors share a line in the real section and the passkey line cannot match. PRECISION items:
  - reference-layout sentence, added;
  - doubled-section case, accepted;
  - test ordering, accepted.
- **External (codex) PRECISION:**
  - init's shorter ask text, now described;
  - fenced-example caveat, added;
  - related-work evidence is summaries;
  - test results to attach at commit.

## Experience fit

- **Source:** Justin's words, 2 December 2026 (topic 141385, message 153084). Every decision put to him should be one he can settle, with the same card on every surface and Face ID only where needed.
- **Before:** a level-1 block asked him a question whose answer did nothing, and the stopper sent him to a missing screen.
- **After:** no dead question is asked. The agent reports plainly or takes a route that destroys nothing, and it checks the stopper's real state.
- **Contrast:** when he genuinely wants a blocked action, he now meets an honest dead end instead of a fake question. That falls short of the goal, so it is recorded as rows D-032, D-032b and D-099, with an owner, a lift condition and a check date.
- **Limit:** nothing measures how often the block occurs, so the improvement is reasoned, not measured.
- **Disposition:** acceptable as an interim step.

## Convergence verdict

Converged at round 4. The final round found nothing that changes what gets built; 6 items left behind. The spec is ready to approve and build.
