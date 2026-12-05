# Convergence Report — Antigravity CLI as a full Instar framework on the owner's Google AI Pro subscription

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's Codex CLI in every one of the 11 rounds,
each with `status: ok` and the verdict "SERIOUS ISSUES". In round 11 the first Codex call timed
out (`degraded: timeout`); it was re-run on the same text, came back `ok` with four design
findings, and those were settled by decision (D121–D124). Only the Codex family was run: no
Gemini-family pass is recorded for any round, so the external review is one non-Claude family,
not two. The clean-door Anthropic second read was not run.

**Reviewer-model disclosure (D7).** Rounds 1–5 ran the six internal reviewers through
`claude -p --model claude-opus-5-5`. Rounds 6–11 ran them as helper subagents of the authoring
session, on claude-opus-5-5. No round ran on another model.

**Standards-Conformance Gate.** It ran every round (counts below, from each round's saved
report). It is signal-only, and its flags were handed to the reviewers each round. **Known
limit:** the gate reads a long spec only partly. In rounds 3, 5 and 10 it flagged that its copy
"ends mid-sentence", while the reviewers who read the whole file confirmed it was complete. So
its verdict on the later sections was not authoritative. PR #4030 ("constitution check reads the
whole spec and says when it did not check") is open to fix this.

## ELI10 Overview

Justin pays for Google's AI Pro plan. It comes with Antigravity, Google's command-line tool for
its Gemini models, and a usage allowance that refills every five hours and every week. Instar
could not use any of that: its agents ran on Claude Code and Codex, and Gemini work cost money
per word through a separate pay-per-use key. This spec makes Antigravity a full Instar engine,
used the same way as Claude Code and Codex: conversations in a topic, scheduled jobs, and the
Gemini design-review pass. Everything runs on the plan Justin already pays for.

Google's terms set three hard limits, and the design is built around them. Instar never touches
Antigravity's login: each machine signs in through Antigravity itself. Antigravity is never
Instar's hidden "brain" for its own quick background checks. And only Justin's own work runs on
his account. Inside those limits the agent is free: it reads the remaining allowance from
Antigravity's own settings page, places work on whichever account and machine has room, keeps
some allowance back for Justin's own use, and when everything is used up it waits like Claude or
Codex would, with one plain message and a one-tap offer to set up one other engine.

The trade-offs are honest ones. An agent that has only Antigravity still needs something for its
quick background checks, so it gets a free Gemini key with one yes/no question. Antigravity can
also spend paid "AI credits" once the plan runs out, and it does not confirm that Instar's
"don't" is obeyed. So an account that holds any credits is not used at all until one tiny,
capped test (at most about 5 cents, under Justin's standing $50-a-day allowance) proves the
setting holds. After that the balance is watched as an alarm.

## Original vs Converged

- **Originally, the spec was phased** and wanted to ship the review lane first. Other lanes would
  come later, on one account, with one machine (the Mac Studio) as the only slot host. Other
  machines would forward their reviews to it. **After review** (round 6, Justin at 20:50: "Please
  do not hobble this ... It should also only take at most 12 hours to fully port antigravity to
  the level of Claude code and codex"), everything ships at once at full parity, several of the
  owner's own accounts are allowed (20:53), and every machine signs in for itself through `agy`.
  Every remaining limit must cite Google's terms clause 6 or Justin's words (§1a).
- **Originally, one home per account** served both reviews and sessions. **After review**, each
  account slot has two homes. A tool-less home holds reviews and the canary, its whole config
  tree checked against a manifest. A tools home holds sessions and jobs, with Instar's MCP
  servers. `agy` has no per-run switch for tools, so a shared home would give reviews tools (D1,
  D28, D72, D84).
- **Originally, machines guarded shared quota with file locks** (two different locks, then a
  stale-lock takeover that could let two runs in). **After review**, there is no lock and no
  shared store. Each machine reads its peers through the existing 10-minute pull, takes one share
  of the headroom per pull, and subtracts every outstanding commitment, local and peer (D3, D26,
  D115, D123). Only corroborated walls are shared (D116).
- **Originally, an Antigravity-only agent had no internal model at all.** **After review**, it
  fills the gap in one fixed order: a held engine such as Codex, then a free Gemini key verified
  free tier, then simple built-in rules. It never lists options, and the outbound message check
  is always built, even with no model (D49, D60, D95, D107). Justin asked for this at 21:02 and
  21:05.
- **Originally, quota came from a weekly cap and run counts.** **After review**, an elected
  reader reads the real five-hour and weekly windows from the owner's settings page every 45
  minutes, with a CLI cross-check for suspect readings (D6, D35, D45, D63).
- **AI credits went through three shapes.** Rounds 7–9 passed `useG1Credits:false` on every
  launch, read the credit balance, and paused on a drop. Round 9 added an "approve credits until
  the reset" card at a full wall (D93). Round 10 removed that card: the balance is 0, nobody asked
  for it, and it contradicts the every-launch invariant (D103). Round 11 replaced the accepted
  "one run's credit" exposure with a no-spend floor. An account holding credits is refused until
  one bounded, approved test proves the override holds for that binary, account and launch mode.
  The test runs only with the account's overflow setting on, and only under a hold every machine
  confirms. After that, the balance watch is a tripwire (D117–D124).
- **Originally, a full wall threw errors or fell back to Claude.** **After review**, it behaves
  like a Claude or Codex wall: capacity wait, one notice through the deterministic funnel, the
  lifeline floor still answering, one one-tap engine offer, and held messages answered once by
  the lease holder after the lift. Claude is never used unless explicitly enabled (D8, D83,
  D92–D94, D106, D111, D113).

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | all six internal + codex | several per reviewer (phased design) | precision items applied in passing | launch-silence rule tied to CPU use; model ladder; source-tree jobs; canary evidence; identity check |
| 2 | all six internal + codex | several per reviewer | as above | one slot lock for both lanes; model-family evidence for reviewer independence; review archive retention |
| 3 | all six internal + codex | several per reviewer | as above | quota-state lock naming; downgrade wiping the pool; owner-work check from request fields |
| 4 | all six internal + codex | several per reviewer | as above | stale-lock takeover race; pinned jobs on downgrade; canary isolation; team-member requests |
| 5 | all six internal + codex | several per reviewer | as above | owner check on forwarded reviews; follow-me copying the login; self-heal before notify; reversal of the payg rule named (§1b) |
| 6 | all six internal + codex (parity amendment) | 21 decisions (D1–D20, D22) | none open | parity rewrite: two homes, canary gate, proxied-on-read peers, no enrolment guard, reader, thresholds, fallback only to enabled engines |
| 7 | all six internal + codex | 40 decisions (D23–D62) | P7, P9 applied | free internal key and the one ask, version and identity gates, env allowlist, owner-side text only, rollback holds, pacing |
| 8 | all six internal + codex | 18 decisions (D63–D80), P8–P13 | none open | credit-balance attribution, one agent-wide reserve, canary records, log anchoring, external-fetch → next door |
| 9 | all six internal + codex | 22 decisions (D81–D102), P14–P17 | none open | run intervals, per-pull divisor, manifest refuses instruction files, full-wall reachability, gate always built |
| 10 | all six internal + codex | 15 decisions (D103–D117), P18–P22 | none open | AI-credit card removed, advisory-only shedding, lease-holder replay, advisory no-provider gate, frameworkFallback, replicated settings store, per-pull share, publishable walls |
| 11 (cap) | all six internal + codex (re-run after a timeout) | 7 decisions (D118–D124), P23–P25 | none open | no-spend floor completed (tripwire, owner decision, mid-session rule, verification at a wall); Codex re-run: per-account/mode record with overflow ON, hold handshake, share subtracts all commitments, bounded spend |

- Round 1 — Standards-Conformance Gate: ran (8 flags)
- Round 2 — Standards-Conformance Gate: ran (5 flags)
- Round 3 — Standards-Conformance Gate: ran (5 flags); its copy was cut short (truncation)
- Round 4 — Standards-Conformance Gate: ran (4 flags)
- Round 5 — Standards-Conformance Gate: ran (4 flags); its copy was cut short (truncation)
- Round 6 — Standards-Conformance Gate: ran (3 flags)
- Round 7 — Standards-Conformance Gate: ran (4 flags)
- Round 8 — Standards-Conformance Gate: ran (2 flags)
- Round 9 — Standards-Conformance Gate: ran (4 flags)
- Round 10 — Standards-Conformance Gate: ran (5 flags); its copy was cut short (truncation)
- Round 11 — Standards-Conformance Gate: ran (4 flags)

The gate truncates long specs, so its verdict on later sections was not authoritative. PR #4030
is open to make it read the whole spec and say when it did not.

Rounds 1–5 did not tally design findings per round: each reviewer reported its own, and their
fixes went straight into the phased draft. Rounds 6–11 recorded one numbered decision per design
finding, or per cluster of findings that shared a fix, so the "decisions" counts there are the
auditable count.

## Proportion

Tier 2: a new execution engine touching money (AI credits, a free key), identity (the owner's
Google account) and every lane. The spec is 2,343 lines.

The Tier 2 cap is 6 rounds. Rounds 1–5 reviewed the phased design. The parity amendment
(operator, 20:50) replaced it, and rounds 6–11 counted as its own six rounds; round 11 is the
cap. ⚠ Eleven rounds on one spec in one evening is a lot. The first five were spent on a design
the operator then set aside as self-imposed limits. The lesson, already recorded: decide scope
against the operator's words and the vendor terms before round 1.

## Round cap

Round 11 is the last round under the Tier 2 cap (rounds 6–11 for the parity amendment). Its
Codex pass first timed out and was re-run on the same text. The re-run's four design findings
were **converged by decision**: D121–D124 were written into the spec, §12 and §13, and no further
round was run. None of the four was left open:

- D121: the verification record is per account and mode, with the overflow setting read ON.
- D122: every machine holding the account must confirm the hold.
- D123: the per-pull share subtracts every outstanding commitment.
- D124: the verification spend is bounded and runs through the existing ledger.

## Experience fit

**Source:** Justin, topic 145625, 2026-12-01.
- 21:02: "we should support an antigravity-only agent and make sure it has an appropriate path
  for the 'quick decision' infra needs such as a light model via any other route such as Gemini
  api, pi, codex, etc. ... someone that installs Instar with antigravity only is notified of this
  gap and suggested a route to fill it".
- 21:05: "It better not be 'list the routes' in some overwhelming way. It needs to uphold
  Instar's high standards of user experience".

**The ordinary journey, compared with that outcome:**
- **A person who installs Instar with only Antigravity** is asked one yes/no question in setup.
  The question is a free Gemini key for quick checks, worded in plain language and naming
  Google's free-tier data use. Approving needs no pasting, no console and no list of routes. The
  agent makes the key itself at first start.
- **If setup was skipped**, the same question arrives once as an Approve/Decline card, approvable
  only by the owner. If a held engine such as Codex already exists, nothing is asked.
- **The gap is filled in one fixed order, never shown as a menu** (§5.3, §5.4, D17, D18, D49,
  D60, D112).
- **At a full wall, the person sees one notice and one one-tap card** for one recommended engine,
  never a list. Each message is answered once after the lift (D83, D111, D106).

**Contrasting cases:**
- An agent with Codex already held never sees the question.
- A "no", or a card left alone for 7 days, is remembered and not re-asked.
- A team member's text never reaches the free key, because only the owner agreed to Google's
  terms (D75).

**Approvals and trust:**
- The owner is asked only for the key (a terms acceptance) and, on an agent without a standing
  spend grant, for the one credit-verification test (D120).
- Echo has Justin's $50/day grant (2026-11-25), so it asks nothing there.
- No repeat asks: a typed setup yes is the decision.
- Repairs go to the repair queue, never Needs-you.

**Evidence limits:**
- The journey is reviewed on paper and in unit and E2E tests. The live check on a throwaway
  Antigravity-only agent (§13) is what proves it.
- Whether Google's settings page shows the overflow setting is still ASSUMED (§0).

**Disposition:** fits the stated outcome. No finding is open.

## Left behind

No design finding is left open. Precision lines from rounds 8–11 (P7–P25) were applied in the
sections they name and are listed in the findings report. Recurring gate flags were weighed and
kept, each with its basis in the spec:

- **Judgment Within Floors (rounds 6–11: reserve 20 %/15 %, pacing 10/min and 1000/day).** These
  are agent-tunable defaults, not stops. Only advisory calls are shed, and gating calls go on to
  Google's 429. The agent tunes them from measured use with a logged reason (§1a, D62, D97,
  D104).
- **The Agent Is Always Reachable (rounds 9–11).** At a full wall the deterministic lifeline
  floor answers, and the wall behaves exactly like a Claude or Codex wall. Clause 6 forbids `agy`
  as the internal model, and D8 forbids Claude unless it is enabled (§6.4a, D103).
- **No Silent Degradation / Signal vs. Authority (rounds 9–11), on the provider-less gate.** It
  runs advisory with recorded overrides, and B15 still blocks. Basis: delivery outranks gate
  strictness (Justin 2026-09-17), and the no-provider state is permanent (D107).
- **Never Silently Cut the Data (rounds 3, 5, 10).** These were caused by the gate's own
  truncation, not the spec. PR #4030 is tracking the fix.
- **A still-ASSUMED fact:** that the overflow setting is readable from the settings page. If it
  is not, no account holding credits is ever used, which is safe (§0, D121).

## Full Findings Catalog

Each round's findings and their dispositions are in
`docs/specs/reports/antigravity-ai-pro-lane-findings.md`. Rounds 5–11 there map every finding id
(security, scalability, adversarial, integration, lessons-aware, decision-completeness, Codex and
the gate) to the decision or text change that answers it, and to the section it lands in. Earlier
rows that a later round superseded are marked so. Summary by round:

- **Rounds 1–4 (phased design; reviewer outputs in the round logs).** The findings covered:
  - the launch-silence rule, the model ladder and source-tree jobs;
  - canary evidence and identity probes;
  - two locks guarding one quota, then a stale-lock takeover race;
  - a downgrade wiping the pool or breaking pinned jobs;
  - forwarded owner checks and team-member requests;
  - backup exclusion by path name.

  Each was fixed in the phased draft. Every one of those mechanisms (locks, forwarding, the
  single slot host) was later replaced by the parity design.
- **Round 5 (phased design).** The findings covered:
  - an owner check trusting a forwarded session;
  - follow-me copying the login;
  - alerts before self-heal;
  - the unnamed reversal of the payg rule;
  - restore skip lists;
  - reservation pruning.

  Each was resolved either in the parity design or by removing the machinery (findings report,
  Round 5 table).
- **Round 6 (parity amendment).** Gate flags: model-list snapshot as a hard boundary,
  cross-store coherence, the attribution of the read-only rule. Codex: 4 design findings and 1
  precision finding. Resolved by D1–D20 and D22.
- **Round 7.** Gate: the reserve cutoffs, attribution, stall coverage, a document standing on its
  own. Codex: 5 design findings. Resolved by D23–D62.
- **Round 8.** Gate: pacing as a hard stop; the credit check cannot prove the setting. Codex: 4
  design findings and 1 precision finding. Resolved by D63–D80 and P8–P13.
- **Round 9.** Gate: reserve and pacing, no-provider fallback, reachability at a wall, verifying
  the credit state. Codex: 4 design findings. Resolved by D81–D102 and P14–P17.
- **Round 10.** Gate: pacing, credit verification, reachability, the no-provider gate's
  authority, truncation. Codex: 3 design findings and 1 precision finding. Resolved by
  D103–D117 and P18–P22.
- **Round 11.** Gate: the no-provider gate, reachability, the accepted credit exposure, the
  one-run credit cap. All reviewers found that the spec still accepted credit exposure after
  D117; resolved by D118–D120 and P23–P25. The Codex re-run found 4 design findings, resolved by
  D121–D124.

## Convergence verdict

Converged at round 11, the Tier 2 cap for the parity amendment (rounds 6–11). The final Codex
findings were settled by decision (D121–D124), and no further round was run. No open finding is
about safety, security or data loss. Every hold in the spec names its basis in clause 6, the
operator's words or consent, or a named agent-tunable default. `## Open questions` is *(none)*.
The spec is ready for the approver's read; `approved` is not set by this report.

**One post-convergence format change.** The convergence-tag writer reads `## Decision points
touched` one row per line. The condensed bullets from round 10 wrapped across lines, so it
refused them. The section was reset as a one-row-per-decision table, with the same decisions,
classifications and floors, and each invariant naming its basis and evidence. The tag writer
also required three `## Maturation plan` fields that were missing or misnamed. `test-agent-live`
names the §13 throwaway-agent checks. `dark-window` is "none by design", with the 2026-12-15
review, after the operator's 20:50 ruling. `ladder` is `frameworks.antigravityCli`, an entry
the build still has to add to `src/data/feature-ladders.json`. No decision changed. The digest
below is of that final body.

related-work-review-sha256: 75fcc3dab95caf13d04e5b2c0a988ececc4278716f492446e3d4cd911e6509a3
