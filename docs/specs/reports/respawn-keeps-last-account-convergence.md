# Convergence Report — A recreated session is not sent back to an account the proactive swap is moving it off

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

The spec-converge cross-model script (`cross-model-review.mjs`, families `codex-cli` gpt-6.3-astra and `claude-code` claude-fable-5) returned `status: degraded, reason: timeout` after about 6 seconds in every one of the six rounds, even with `--timeout-ms 600000`. The script loaded the reviewer module from the worktree's own `dist/` build. Last reason: `timeout` (the driver gives up after about 6 s, while a direct `codex exec` call succeeds). Gemini is inactive (`gemini-not-authed`) and grok is not enabled.

Supplementary, not a substitute for the script: in rounds 2 to 6 a manual GPT pass ran. It used `codex exec --skip-git-repo-check -s read-only` (gpt-6.3-astra) on the `reviewer-cross-model.md` template, with the spec and the source diff included inline. Its verdicts were SERIOUS (round 2), then MINOR in rounds 3 to 6. Its findings appear in the catalog below. The approver should read this banner before applying `approved: true`.

related-work-review-sha256: 8735f1012d9934560045bcd284f9002deaf64ac62dc307c0c5e16870eb0579eb

## ELI10 Overview

Instar runs each conversation under one of several subscription accounts. When it is turned on, a proactive mover moves a running conversation off an account that is getting full (by default at 80%). It then writes a swap record. Separately, when a conversation's session is recreated (rebuilt to continue the same conversation), the account chooser picks again from scratch. It prefers the account whose weekly limit resets soonest, and it accepts accounts up to 90%.

These two rules can disagree. A conversation moved off account A at 85% can be recreated straight back onto A, because 85% is still under 90% and A resets first. The mover then moves it again. That extra move has no record, and the conversation is restarted again.

The change: when a resumed conversation is recreated on a machine where the mover is running, the chooser checks whether its normal pick is at the mover's line. If it is, and the conversation's previous account passes the same filters and is under the line, it keeps the previous account. In every other case it picks exactly as before. A brand-new conversation, an agent without the mover, and an explicit move to a named account are all unaffected.

## Original vs Converged

- **Originally**, a resumed conversation kept its previous account whenever that account was eligible. Reviewers showed this overrides soonest-reset order for every resumed conversation, which wastes expiring room on the account that resets sooner. **Now** the previous account is kept only in the case that causes churn: the normal pick is at the proactive mover's line and the previous account is under it.
- **Originally** the line was read from config whether or not the mover ran. **Now** it is read from the running mover. With no mover there is no line and nothing is kept.
- **Originally** a previous record for the same tmux name was enough. **Now** the record must carry the same Claude session id as the conversation being resumed, so a fresh conversation that reuses a name does not inherit an account.
- The check uses the mover's own predicate (`accountAtPressure`) on every path. The spec no longer claims the move would be immediate, because the mover's dwell and brakes can delay it.
- The placement log now records what was offered (`preferredAccountId`, `preferredInTopTier`, `proactiveLinePct`), so missed keeps can be counted as well as kept ones. The graduation criterion now checks both directions using every condition the code applies, plus a reconciliation against session records.
- An unmeasured previous account never beats a measured one (same-tier rule), and a Fable no-room fallback never keeps.

## Iteration Summary

Standards-Conformance Gate (`POST /spec/conformance-check`, advisory, checked every round, never degraded). Possible-violation flags per round: 7, 7, 8, 6, 7, 7. They were weighed by the reviewers each round, and the material ones were folded in (see the catalog).

| Round | Reviewers who flagged DESIGN | Design findings | Left behind | Spec changes |
|-------|------------------------------|-----------------|-------------|--------------|
| 1 | adversarial, integration, decision-completeness, lessons-aware (six separate agents) | 4 themes (unmeasured tier wins; shadow row; pinned path untested / graduation; overrides reset order) | 5 precision | top-tier guard; shadow oldPick unchanged plus `kept-previous`; `selectAccountKeeping`; resume-only; fail-open lookup; parent principle |
| 2 | manual GPT (3), combined panel (1) | 4 (conversation identity; shadow explanation; graduation; resume stickiness still overrides reset order) | 3 | Claude session id match; keep only against the proactive line; integration reproduction; narrowed graduation |
| 3 | manual GPT (2), combined panel (1) | 3 (keep runs with the mover off; "immediate move" claimed; graduation too broad) | 6 | line from the running mover; mover predicate; graduation scoped |
| 4 | manual GPT (2); panel 0 | 2 (missed keeps not countable; "not walled" versus the pinned path) | 7 | shadow row records preference and line; "walled" defined |
| 5 | manual GPT (1); panel 0 | 1 (graduation omits tier and Fable conditions) | 4 | `preferredInTopTier`; full predicate; lifecycle stated |
| 6 | manual GPT (1); panel 0 | 1, accepted at cap after folding (preferences never offered) | 3 | session-record reconciliation in graduation |

Round 1 used six separate reviewer agents. Rounds 2 to 6 used **one combined agent that applied all six lens prompts** in a single pass, to keep review cost in line with a small change. This is a reduced-independence posture, disclosed here.

## Proportion

⚠ 6 rounds, the Tier 2 cap, on a change of about 76 added and 12 removed source lines across 8 files (Tier 2 by the classifier's file count). Every DESIGN finding from round 4 on came from the manual GPT pass and concerned the graduation evidence rule, not placement behaviour. The internal panel was quiet on design from round 4.

## Left behind

- **Accepted at cap (round 6):** graduation must also catch preferences never offered. This was folded into the spec's graduation criterion as a reconciliation against session records, without a further review round. It is an evidence rule, not a placement, safety or data-loss issue.
- Related-work search was not exhaustive: no paging through every pull request, and no searches for "session affinity" or "login continuity". No overlap was found in what was searched. (GPT, rounds 4 to 6.)
- The conformance gate repeatedly flagged:
  - Judgment Within Floors: the line is the mover's own configured value, not a new limit.
  - Recall by meaning.
  - Multi-machine posture: the previous account is not carried across machines (listed in the spec's Left behind).
  - Bug-Fix Evidence Bar: no live replay (Known limit 1).
  - Maturation path: the ladder line says not applicable, with its reason.
  - No Deferrals: the left-behind items are handed to the token pacing project through the coordinating session.
- A placement made during server start, before the mover exists, keeps nothing (stated in the spec).
- Rows with rolled or stale windows read unknown in graduation (stated in the spec).
- Moves by hand or by explicit pin, a different tmux name, and cross-machine moves are not kept (spec Left behind; owner: the token pacing project).
- The pinned resolver ignores observed-wall memory (existing behaviour, Known limit 4).

## Full Findings Catalog

**Round 1** (six separate internal agents; script externals degraded; no manual GPT pass)
- Security: clean, apart from one note on the tier rule that was later folded in. Scalability: clean.
- Adversarial A1 (DESIGN): an unmeasured previous account could beat a measured top pick. Resolved: same-tier guard.
- Integration:
  - I1 tier;
  - I2 no expiry;
  - I3 pinned path untested;
  - I4 graduation evidence (DESIGN).

  Resolved: tier guard; the 24-hour resume expiry is reused; `selectAccountKeeping` plus a test; graduation rewritten.
- Integration P1 to P5 (precision): wording and test placement, folded in.
- Decision-completeness DC-1 (DESIGN): the shadow row would misreport kept picks. Resolved: `oldPick` stays today's rule and the row gains the `kept-previous` reason. Counts 4/0/1.
- Lessons-aware:
  - F1: overrides the reset-order rule (DESIGN);
  - F2: tier;
  - F3: pinned test;
  - F4: shadow row.

  F2 to F4 were resolved as above. F1 was carried into round 2.
- Conformance, 7 flags: Judgment Within Floors, Verify the State, Recall, Multi-Machine, Bug-Fix Evidence Bar, Maturation Path, Constitutional Traceability. Resolved by adding a parent principle and the evidence section.

**Round 2** (combined panel; manual GPT: SERIOUS)
- GPT D1 (DESIGN): conversation identity. Resolved: Claude session id match.
- GPT D2 (DESIGN): shadow row explanation. Resolved: `newPick` is the ranking and `executed` is the launch.
- GPT D3 (DESIGN): graduation. Narrowed.
- Panel D1 (DESIGN): resume-only stickiness still overrides reset order, and the only established harm is the band between the 80% mover line and the 90% soft threshold. Resolved: keep only when the normal pick is at or over the line and the previous account is under it. Counts 6/0/3.
- Conformance, 7 flags, including identity verification: folded in.

**Round 3** (combined panel; manual GPT: MINOR)
- GPT DESIGN 1: crossing the line was treated as proof of an imminent swap, although dwell can delay it. Resolved: the policy is stated, with no claim of immediacy, and Known limit 6 is added.
- GPT DESIGN 2: graduation too broad. Resolved: scoped to kept recreations, with zero rows read as unknown.
- GPT precision: "executed" means selected, not launched; related-work coverage. Folded in.
- Panel I1 (DESIGN): the keep rule ran with the proactive swap off (it is opt-in). Resolved: the line comes from the running monitor (`swapLinePct`); with no monitor, nothing is kept.
- Panel precision, all folded in:
  - I2: Known limit 6 was backwards.
  - DC1: a shared constant. Superseded, because the line is now read from the monitor.
  - DC2: zero kept rows means unknown.
  - L1: use the mover's utilization reading.
  - L2: the integration test covers switch-off.
  - L3: misplaced comments.
- Conformance, 8 flags, including Cross-Store Coherence, Claims Carry Evidence and Attributed Statements. Resolved: the agent's config is qualified as reported by the operating session, and the operator attributions now point to the `compareWeeklyReset` code comment.

**Round 4** (combined panel: 0 DESIGN; manual GPT: MINOR)
- GPT DESIGN: graduation never measures missed keeps. Resolved: the row records `preferredAccountId` and `proactiveLinePct`, and graduation judges both directions.
- GPT DESIGN: "not walled" conflicts with the pinned resolver ignoring observed walls. Resolved: "walled" now means a recorded 100%, and wall bounces are counted separately.
- GPT precision: the incident is stated as fact. Resolved: it is labelled as reported, and the test is renamed "reconstructed".
- Panel precision, all folded in:
  - P1: "immediate" wording in code comments and test names.
  - P2: the braked path's `sourceEligible` needs fresh readings (now in Known limit 6).
  - P3: which readings count.
  - P4: owner for the left-behind items.
  - P5: test name.
  - P6: ELI16 exclusion wording.
  - P7: `lessons-engaged` frontmatter.

  The panel also verified the lazy wiring order of the monitor reads. Counts 7/0/0.
- Conformance, 6 flags: folded in or left behind, as above.

**Round 5** (combined panel: 0 DESIGN; manual GPT: MINOR)
- GPT DESIGN: the graduation predicate omits the tier and Fable conditions. Resolved: `preferredInTopTier` is recorded, and the predicate lists every condition the code applies.
- GPT precision:
  - monitor existence versus activity: the lifecycle is now stated;
  - "byte-identical": now "account selection unchanged";
  - related-work coverage: left behind.
- Panel precision, all folded in:
  - default-path wall memory not visible in the row (now `preferredInTopTier`);
  - which readings count (now named);
  - `differs` does not count kept picks (stated);
  - ELI16 overstated where the log runs.

  Every reader of the shadow log was checked for the new optional fields.
- Conformance, 7 flags.

**Round 6** (combined panel: 0 DESIGN; manual GPT: MINOR)
- GPT DESIGN: graduation cannot detect preferences that were never offered. Folded in as reconciliation against session records, and accepted at the cap.
- GPT related-work blind spots: left behind.
- Panel: it verified line by line that the graduation predicate matches the code's keep condition, with every mismatch reading as unknown. It also verified the monitor lifecycle: assigned once, never stopped.
- Panel precision, all folded in:
  - startup placement reads no line;
  - rolled or stale rows read unknown;
  - a row without a line reads unknown.
- Counts: frontloaded-decisions 7, cheap-to-change-tags 0, contested-then-cleared 3. Fixed limits: none new.
- Conformance, 7 flags.

## Experience fit

The goal is to use every account fully before it resets, soonest reset first, and to stop a session that was moved for pacing from silently drifting back. The change keeps soonest-reset order everywhere except where following it causes a move the mover would undo. A fresh conversation still uses the 80 to 90% band. Once the first account drops back under the line, a resumed conversation returns to it. The person is never asked to do anything. Whether churn actually falls is not yet measured, so it is unknown rather than zero.

## Reviewer models per round

- Internal: Claude (this agent's model, Opus 5.5).
  - Round 1: six separate general-purpose agents.
  - Rounds 2 to 6: one combined agent per round.
- Script externals: codex-cli gpt-6.3-astra and claude-code claude-fable-5, degraded with `timeout` in all six rounds.
- Manual GPT pass: gpt-6.3-astra through `codex exec`, rounds 2 to 6.
- Gemini: not available (`gemini-not-authed`).

## Convergence verdict

Converged at the round cap, round 6 of 6. The internal panel found no design findings in rounds 4, 5 and 6. The last outside design note was about graduation evidence; it was folded into the spec and accepted at the cap. It is not a safety, security or data-loss issue. The outside review ran only as supplementary manual passes, because the script degraded in every round. The spec is ready for the approver's decision.
