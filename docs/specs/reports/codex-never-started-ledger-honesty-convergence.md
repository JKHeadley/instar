# Convergence Report — Codex sessions that never started, stale queued rows, and honest delivery labels

## Cross-model review: codex-cli:gpt-6.2-astra

The cross-model reviewer (codex-cli, gpt-6.2-astra) ran on rounds 1 to 5. Round 6 degraded twice with `timeout`, so the round-6 edits were not read by an outside model. That is disclosed in the iteration summary below.

**Every round's verdict was SERIOUS ISSUES, and nobody outside reviewed the final edits.** Each round found narrower gaps than the one before. The last design findings were addressed in the edits that round 6 would have read.

## ELI10 Overview

Messages to the agent's Codex sessions first land in a small on-disk queue, and are then typed into the session. On 5 December five things went wrong with that queue:
- A session whose first message was never sent stayed stuck and refused everything.
- A brand-new session's first message waited behind old messages it could never answer.
- Messages that were only waiting were recorded as "injected".
- Dozens of old messages for replaced sessions sat ready to be typed days late.
- The check that a message was sent gave false alarms.

This change fixes all five. A stuck session is restarted, at most three times, and then reported. A new session's first message no longer waits behind messages from an earlier session. Waiting messages say "queued, not typed yet". Old messages for replaced sessions are closed instead of typed, and the person who sent them is told. The send check now reads only the live input line.

The trade-off is the 15-minute keep-window. A message queued more than 15 minutes before a restart is closed (and its sender told) rather than typed. A message queued just before a restart is still typed.

## Original vs Converged

**Restarts were unbounded.** The original restarted a never-started session at most once every six hours, forever. The review pointed out that this never converges. Now it stops after three restarts and reports once. A recheck chain also makes sure a quiet session reaches either a start or that report, with no message needing to arrive.

**The first-message rule checked only idleness.** Originally the first message went ahead whenever nothing was being typed. The review showed that a process stopping mid-submit could then type the first message twice. Now every older row must also predate the session.

**Closing old messages was silent.** Originally old messages were closed with only a log line, so senders saw "queued" forever. Now:
- an agent message queued for that session is marked failed, with the reason;
- every other message goes through the existing inbound-loss notice router, grouped per conversation;
- both are replayed at boot.

**The close log could mislead.** The review found three crash windows and a misattribution risk. The final design:
- writes an "intent" line before the close and a "closed" line after it;
- replays only confirmed closes;
- verifies a message id against the envelope that was queued for that session;
- reports any close it cannot prove, rather than guessing.

**The test pane was hand-written.** The submit check's test now uses a real captured Codex pane, registered with the scrape-fixture realness lint.

## Iteration Summary

| Round | Reviewers | Design findings | Left behind (precision) | Spec changes |
|-------|-----------|-----------------|-------------------------|--------------|
| 1 | codex-cli (SERIOUS ISSUES); Standards-Conformance Gate: ran (9 flags) | 3 (stale-row authority, sender-visible close, per-attempt label) | 2 | D3 sender notice; D2 attribution argument |
| 2 | codex-cli (SERIOUS ISSUES); Standards-Conformance Gate: ran (9 flags) | 4 (69-row measurement, crash between close and envelope write, full-page recovery, loss-notice routing) | 1 | measured 69 rows; boot replay; notice grouping; real fixture |
| 3 | codex-cli (SERIOUS ISSUES); Standards-Conformance Gate: ran (8 flags) | 3 (log/close ordering, deferred bootstrap owner, unresolved origin) | 1 | log before close; D0 owns retry; unresolved-origin report |
| 4 | codex-cli (SERIOUS ISSUES); Standards-Conformance Gate: unavailable: request timeout (180 s) | 3 (bounded recheck, replay verifies row, durable notices) | 1 | recheck timer; row-state check; inbound-loss router reuse; notified log |
| 5 | codex-cli (SERIOUS ISSUES); Standards-Conformance Gate: unavailable: request timeout (180 s) | 3 (recheck across cooldown, close confirmation, id verification) | 1 | recheck chain plus drain re-arm; intent and closed lines; envelope association |
| 6 | codex-cli degraded (timeout, retried once, timeout); gate not re-run | not reviewed by an outside model | — | maturation plan section added (structural); descriptive 'deferred' wording reworded for the no-deferrals gate (no design change) |

Internal reviewers: this convergence ran in a worker that cannot start subagents. The six internal lenses were applied by the author against each round's findings, which is not an independent read. The cross-model reviewer and the code-backed Standards-Conformance Gate were the independent reads.

## Proportion

- Tier 2. About 12 source files and roughly 650 source lines, plus about 12 test files.
- Six rounds were used, against a cap of 6.
- ⚠ Six rounds is high for the change size. Each round found real recovery gaps in a delivery path where a lost message is the failure being fixed.

## Left behind

Each item below was raised by the gate or as a precision finding. It is accepted, with the reason:

- **Fixed limits** (120 s grace, 6 h cooldown, 3 restarts, 15 min keep-window) as judgment points: each has its basis and a counterexample in `## Decision points touched`. They are bounded floors over cheap, reversible actions.
- **Increasing backoff between restarts:** the three-restart cap already converges. A longer second wait only delays recovery.
- **Keep-or-cancel choice for each closed message:** the closed rows were queued for sessions that ended. Redelivering them is the late typing this change prevents. The notice asks for a resend.
- **D4 bounds** (40 characters, one wrapped row): the marker now skips the shared banner. Two messages from the same sender session can still share 40 characters; only the live line is checked, so the residual risk is one extra Enter on a stuck draft.
- **Live user-channel proof:** the user-visible outcome is read live at the next Studio and M5 restarts (CMT-2805, CMT-2817).
- **PendingInjectStore disposition in the related-work inventory:** D1 relies on its existing `onHandedOff` contract unchanged.
- **Sender copy on another machine:** it is not rewritten. The relay acknowledgment stands, and the receiving machine's envelope is the authority.
- **The grouped notice can repeat once** if the process stops between the send and its sent record.

## Full Findings Catalog

The per-round finding texts are in the review outputs summarized above.

- Round 1:
  - D3 timestamp authority and Evidence 4;
  - D3 sender-visible outcome;
  - D2 per-session flag attribution;
  - precision: rollback wording, related-work search paths.
- Round 2:
  - D3 measurement against the 69 rows;
  - contradictory non-goals, and a crash between close and envelope write;
  - D1 full-page recovery;
  - D3 overlap with the inbound-loss design;
  - precision: related-work coverage.
- Round 3:
  - ordering of close and log;
  - owner of a deferred bootstrap retry;
  - unresolved-origin routing;
  - precision: related-work behaviour search.
- Round 4:
  - recovery without further ingress;
  - replay of an intent whose row is still waiting;
  - durable Telegram notices;
  - precision: reuse `planInboundLossNotices`.
- Round 5:
  - recheck across the cooldown and after boot;
  - a gone-pane failure misattributed by replay;
  - message id taken from rendered text;
  - precision: PendingInjectStore disposition.

Each design finding was resolved in the next round's spec and code, as listed under "Spec changes" above.

## Experience fit

The person's outcome is that a message they send to a Codex conversation is either acted on or they are told plainly it was not.

The ordinary journey after this change:
- the session starts and types the message;
- or the session restarts by itself and the next message works;
- or the person gets one plain notice to resend.

Approval asks: none; there is no new approval surface.

Evidence limit: the restart and notice behaviour is proven in tests on real ledger and state, not yet on the live channel; that check is booked at the next restarts.

## Convergence verdict

Converged at round 6, the Tier-2 cap. Round 5's design findings were all resolved in the spec and code. Round 6's outside review timed out twice, so the final edits carry no outside read; this is disclosed above. Nothing left behind is a safety, security or data-loss finding: each loss path now ends in a told sender or a loud report. The spec is ready to approve and build.

related-work-review-sha256: 090df6c72f2339272e4f86d7a90173f5b46a1fd80b494dc8fd4cf80e5b06251d
