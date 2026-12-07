---
title: "Codex sessions that never started, stale queued rows, and honest delivery labels"
slug: "codex-never-started-ledger-honesty"
author: "Echo"
parent-principle: "Verify the State, Not Its Symbol"
eli16-overview: "docs/specs/codex-never-started-ledger-honesty.eli16.md"
review-convergence: "2026-12-06T16:11:35.207Z"
review-iterations: 6
review-completed-at: "2026-12-06T16:11:35.207Z"
review-report: "docs/specs/reports/codex-never-started-ledger-honesty-convergence.md"
related-work-review-sha256: 090df6c72f2339272e4f86d7a90173f5b46a1fd80b494dc8fd4cf80e5b06251d
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Echo (Echo Bugs session), 2026-12-06, after reading docs/specs/reports/codex-never-started-ledger-honesty-convergence.md; agent approval per 2.0 Rule 82 (no constitution or CODEOWNERS path touched)"
---

# Codex sessions that never started, stale queued rows, and honest delivery labels

**Constitutional parent: "Verify the State, Not Its Symbol".** Every defect here is a symbol
standing in for a state it did not match: "injected" written for a message that was only
queued; a first-40-characters marker that was a banner shared by every agent message; a
`prepared` row standing for a message that still belonged to a session that had ended.
Secondary: "Close the Loop" (a session that can never start refuses messages forever, with no
path back).

Tracked as CMT-2795 (the never-started fix, from the Chief of Staff via echo-small-failures-big-delays,
5 Dec 2026) with four scope additions recorded the same day.

## Evidence (5 Dec 2026, Studio)

1. `echo-solving-puzzles` (Codex) refused nine agent messages over eleven hours: its first
   message was typed but never submitted, so it had no rollout id, and Stage B refuses any
   message it cannot verify against a transcript. Telegram ingress respawns on that refusal;
   agent messages do not.
2. Scaling (conversation 145097) got a blank first turn: its bootstrap message was held back
   behind an older unanswered row of the same conversation (`hasOtherActiveDispatch`), was left
   `prepared`, and the prepared drain only serves sessions that already have a rollout id. A
   blank session gets one only from its first turn, so it never started (rows 748/749).
3. 46 agent messages between 14:49 and 15:00 were recorded "delivered: injected into session X"
   while Stage B had only queued them as `prepared` rows; they were never typed.
4. 69 `prepared` rows (oldest 30 Nov) survived Stage B being switched off and would have been
   typed hours or days late the moment it was switched back on.
5. The injection checker read delivered messages as "unsubmitted": its marker was the first 40
   characters of the text (the shared `━━━` banner) and it matched on any `›` line, and Codex
   draws every sent message in its history with `›`.

## Design

All changes are in `SessionManager` (excluded from the Stage-B certified set) and the
messaging layer; `InboundDeliveryStore` (certified) is not edited. Each uses existing store
transitions only.

### D0. Never-started signal and one restart
`SessionManager.noteCodexNeverStarted(session)` emits `codexIncarnationNeverStarted` when a
Codex session with no rollout id refuses a message, at least 120 s after it started, with no
replayable pending first message. The pure rule `codexNeverStartedDecision`
(`src/core/codexNeverStartedPolicy.ts`) allows one restart per session name per six hours and
three in all until a session under that name reports a rollout id (which clears the history);
after that it reports once through DegradationReporter and stops, so sustained failure
converges instead of restarting four times a day forever. `wireCodexNeverStartedRestart` (used
by the server) restarts the session through `SessionRefresh.refreshSession` (the path
`POST /sessions/refresh` and `/restart` use, keeping its conversation context). Registered as
self-action controller `codex-never-started-restart` (bound 3 over a 3-day pressure run).

### D1. The first message goes ahead of rows that cannot be answered
In `rawInject`, a pre-rollout bootstrap (the session's own pending first message, with no
rollout id) is no longer held back behind the conversation's older active rows when nothing in
this process is typing into the pane or holding an effect for the conversation
(`bootstrapMayPassStaleActiveRows`) AND every unanswered row of the conversation was created
before the running session started (identity, not just idleness: a row created during this
session, for example by a process that stopped right after typing this same first message,
keeps the wait; a full 100-row page or an unreadable start time also keeps it). The full-page
case is not a permanent barrier: every dispatched row carries an observation deadline (15 min
after it is typed), and the observer marks rows past it `unknown`, which takes them out of the
page, so a backlog drains below 100 within one deadline.

Who retries a first message that had to wait: when the bootstrap is left `prepared` (full
page, busy pane, or a row created during this session), its custody passes to the ledger and
the bootstrap clears its pending record (CMT-2537 `onHandedOff`). The session still has no
rollout id. Two triggers then raise D0 (no replayable pending record any more): (1) when the
first message is left queued, SessionManager arms a recheck chain just after the 120 s grace
(`scheduleNeverStartedRecheck`, one per session incarnation): if the session still has no
rollout id it asks for the restart, then re-arms itself for the policy's next allowed time
(`nextNeverStartedEligibleAt`, the end of the six-hour cooldown), until the session starts,
ends, or the policy reports and stops; the prepared drain also arms it for any never-started
session holding a queued row, which rebuilds the chain after a server restart; (2) any later
message to the session is refused and asks too. Both go through the same bounded policy, so
they never double the restart, and a quiet session always reaches either a start or the
one-time report. The restarted session's own first message starts it; the
waiting row is from the previous session, so D3 closes it (and tells the sender) if it was
queued more than 15 min before the restart, otherwise it is typed after the new first turn.
Tested: a queued first message with no further message raises the restart from the recheck,
and a queued first message followed by a later message raises it from the refusal. Such rows were
typed into an earlier session and cannot be answered in this one. If anything is in flight for
the pane or conversation, the FIFO wait is unchanged. Later messages of a started session still
wait behind unanswered rows exactly as before.

### D2. Queued is reported as queued
`rawInject` records, per session, when it accepted a message by leaving it `prepared` (the pane
was busy, or older messages were waiting). `SessionManager.consumeQueuedNotTyped` reads the flag
once; the production message-delivery tmux operations expose it; `MessageDelivery` returns
`queuedNotTyped: true`; `MessageRouter` and `DeliveryRetryManager` then record "queued for
session X: accepted by its delivery queue, not typed yet" instead of "injected into session X".
The phase stays `delivered`: custody has passed to the session's durable queue, and a phase of
`queued` would make the retry lane type it a second time.

Attribution is per attempt by construction: the flag is cleared at the start of every
`rawInject` call, set only in its two wait returns, and read by `MessageDelivery` in the
same synchronous turn, straight after `sendKeys` returns, with no `await` between. Node runs
that span on one thread, so no other attempt can set or consume the flag in between. Tested
with a queued attempt followed by a typed one to the same session.

### D3. Rows queued for an earlier session are closed, not typed
The prepared drain closes a row whose `createdAt` is more than 15 minutes before the running
session's `startedAt` (`EARLIER_SESSION_ROW_GRACE_MS`), using the store's existing terminal
transition `prepared → dispatch-failed` (the one a gone pane gets), and appends one line to
`.instar/logs/stale-prepared-closeout.jsonl`. A row queued in the last 15 minutes before a
restart is still typed: it is current, and a restart often happens to deliver it. An
unreadable start time closes nothing. The rule is identity-based (the row was accepted while an
earlier session held the name); the 15 minutes is a keep-window for recent rows, not the test
of staleness. A days-old row created during the current session is not closed: it belongs to
this session and waits its turn.

Measured against the 69 rows on the Studio (read 6 Dec 07:58 PT from the ledger and the
running sessions' start times): the rule closes 49 (rows from sessions that have since been
replaced: Increasing Throughput 31, Machine Stewardship 9, Engine Feature Optimization 5,
Pipeline Strategy 2, Scaling 1, Telegram Parity 1) and keeps 20 that were queued during the
sessions still running. Those 20 are the case Stage B being switched off and on inside one
session creates: they belong to the running session, so this rule types them in order when the
drain runs again. Whether a long-held queue should be typed after a planned re-enable is an
operational decision taken before the re-enable, with the existing reviewed close-out list
(CMT-2805), not by an age rule here.

The sender learns of the close (A Refusal Stays a Refusal). SessionManager emits
`codexEarlierSessionRowClosed` with the agent message id read from the row's text
(`Message ID: <uuid>`, written by MessageFormatter). The server then (a) marks that message's
envelope `failed` with the reason "closed, never typed: it was queued for an earlier session of
X, which has been replaced; resend it if it is still needed" (new valid transition
`delivered → failed`; `failed` is terminal for every retry lane, so nothing is retyped) only
when that envelope is verifiably the one queued for this session: it is `delivered` and its
transitions carry "queued for session <incarnation>" (D2). An id read from the text that does
not match (for example a quoted `Message ID:` line in someone's Telegram message, or a message
that was typed or read) is not failed; that close goes to the conversation notice instead, and
(b) for any other origin, sends one grouped notice per conversation per drain pass with the
count, asking the person to resend anything still needed (no close is dropped by a throttle).

Recovery: two log lines per close. An `intent` line (with the message id) is written BEFORE the
row is closed and a `closed` line right after the transition. Only a close with both lines and a
row that really is `dispatch-failed` counts (`scanCloseLog`), so a row that failed another way
(a gone pane uses the same terminal state) is never described as closed for an earlier session;
an intent with a failed row but no `closed` line cannot be attributed and is reported through
DegradationReporter at boot instead of being guessed.
A stop between the two leaves a line for a row still `prepared`; the next drain pass closes it
(same predicate). If the line cannot be written, the row is held: neither closed nor typed that
pass. At boot the server replays the log, and a logged close counts only when the ledger row
really is `dispatch-failed` (`inboundDeliveryTransportState`), so a stop between the line and
the close never fails a message whose row is still waiting. Agent messages: the replay marks the
envelope failed through the same idempotent `recordEarlierSessionCloseout`. Other origins: each
row whose notice was handed to the notifier is recorded in
`logs/stale-prepared-closeout-notified.jsonl`; at boot every closed, not-yet-told row is told,
so a stop inside the 2 s grouping window delays a notice but never loses it (a stop after the
send and before the record can repeat it once). Tested: a close that cannot be logged holds the
row; the replay skips a row still `prepared`; the resume returns only closed, untold rows.

Origin routing: an agent message is told through its envelope. Every other closed row goes
through the existing inbound-loss router `notifyInboundLoss` / `planInboundLossNotices`
(*Inbound Delivery Is Sacred*): grouped per originating topic, then the attention topic for an
origin that is not a topic, then a loud log if neither is set. No routing of its own. The authoritative record of the sender's
outcome is the agent message's envelope on the machine that ran the session (where same-machine
senders read it); a sender on another machine already received the relay acknowledgment and
sees the outcome by reading the message's status there.

### D4. The submit check reads the live input line with a real marker
Fixture realness: `isMarkerStuckAtPrompt` is registered in the scrape-parser registry with a
real captured Codex pane (`tests/fixtures/captured/codex-pane-sent-banner/`, captured 6 Dec on
the Studio): a sent message shown in history as `› ━━━…` and the live `› Ask Codex to do
anything` line. Conversation text is filled same-length (x/X/0), every structural byte is
kept. The test proves the old banner marker matched the history line and the new check does
not, and that the same message on the live line is read as waiting.

`extractInjectionMarker` skips leading whitespace and rule/box characters before taking the
first 40 characters, and `verifyInjection` uses that shared function. `isMarkerStuckAtPrompt`
only treats the last prompt-character line in the pane (the live input line, plus its wrapped
next row) as the input; earlier prompt lines are history. The pi (rule-sandwich) branch is
unchanged.


## Decision points touched

| Decision point | Classification | Notes |
|---|---|---|
| D0 never-started signal (`noteCodexNeverStarted`) | judgment-candidate | Floor: emits only for a Codex session with no rollout id, past 120 s, with no replayable first message, once per name per 6 h. Arbiter: the server listener, which restarts through `SessionRefresh` (that path has its own refusals: busy, protected, not found). Exemption argued for a richer arbiter: the action is one ordinary restart that keeps the conversation; the inputs are all exact facts, not competing signals. |
| D0 grace 120 s | judgment-candidate | Basis: the observed slow first submit lands well inside 120 s (verifyInjection's whole ladder is 9 s); a longer grace only delays recovery. Counterexample considered: a Codex start that takes over 120 s to report its id; it is restarted once, which keeps its conversation, and the 6 h re-flag window prevents a loop. |
| D0 re-flag window 6 h and limit of 3 | judgment-candidate | Floor: at most one restart per 6 h and three until the session starts, then one report and stop. Counterexample: a session that needs a second restart within 6 h waits for Telegram ingress (which already respawns) or an operator restart; after three, the report names the session. |
| D1 bootstrap passes stale active rows | invariant; basis: enumerable-domain; evidence: the only in-process states that can make an active row belong to the current pane are a busy injection sequencer, a held effect tail for the pane, or a live effect for the conversation, and all three are checked | A blank pane has no transcript, so no other row can be answered in it. |
| D2 queued-not-typed label | invariant; basis: enumerable-domain; evidence: rawInject has exactly two wait returns (other active dispatch, busy pane or earlier drainable row), and both set the flag | Label only; phase and custody are unchanged. |
| D3 close rows from an earlier session | judgment-candidate | Floor: closes only `prepared`, open, Codex rows whose createdAt is more than 15 min before the running session's startedAt, via the store's existing terminal transition; unreadable start time closes nothing. Arbiter: none beyond the floor; exemption argued: the closed rows were queued for a session that has ended (the evidence rows were 1 to 6 days old) and the audit line names each one. |
| D3 grace 15 min | judgment-candidate | Basis: a restart to deliver a message happens within minutes of the message; 15 min keeps those. Counterexample: a message queued 20 min before a restart is closed rather than typed; its sender's copy already reads "queued, not typed yet" (D2) and the audit line names it. |
| D4 submit marker and live line | invariant; basis: enumerable-domain; evidence: every supported TUI draws its input line as the lowest prompt-character line (Claude ❯, Codex ›, Gemini │ *); pi's rule-sandwich branch is unchanged | Detection only (feeds the existing Enter-recovery ladder). |

## Multi-machine posture

- D0 restart signal: machine-local by design; machine-local-justification: hardware-bound-resource — the tmux pane being restarted exists only on the machine that runs it, and the restart runs where the session lives.
- D1, D3 ledger decisions: machine-local by design; machine-local-justification: hardware-bound-resource — the inbound delivery ledger rows are owned per machine with owner epochs (existing transfer rules unchanged), and each decision is about a pane on that machine.
- D2 label: replicated through the existing message-store envelope sync, unchanged; the label is part of the envelope's transition list.
- D4 marker: machine-local by design; machine-local-justification: hardware-bound-resource — it reads the local tmux pane.
- No new notice, URL or status field.

## Frontloaded Decisions

1. Phase of a queued message stays `delivered` (custody passed to the durable queue); only its reason changes. A `queued` phase would make the retry lane type it twice.
2. D3 uses the existing `prepared → dispatch-failed` transition, marks the agent message's envelope on this machine `failed` (replayed from the audit log at boot), and sends a Telegram conversation one grouped notice per drain pass.
3. Restart path for D0 is `SessionRefresh.refreshSession` (keeps conversation context), not a kill-and-spawn.
4. No config switch: these correct defects in a path that is already live where Stage B is on.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-06T15:43:10Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/messaging/MessageRouter.ts",
    "src/messaging/MessageDelivery.ts",
    "src/messaging/messageDeliveryTmuxOps.ts",
    "src/messaging/DeliveryRetryManager.ts"
  ],
  "keywords": [
    "never-started",
    "stale-prepared",
    "injection-marker",
    "queued-not-typed",
    "prepared",
    "inbound delivery",
    "loss notice",
    "stale custody"
  ],
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "read GET /projects on the Studio only; no other machine's project list",
      "evidence": "No open project names Codex first-turn delivery, the prepared drain or delivery labels; CMT-2795 is tracked as a commitment, not a project.",
      "locator": "evidence:studio-get-projects-20261206",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "dev:claim-check keyword match: docs/specs/audit-never-started.md (a register of recurring audits; shares only the word 'never-started'). Also read docs/specs/inbound-delivery-sacred.md (Telegram inbound loss reporting: originating-topic routing, aggregation, unresolved-topic fallback).",
      "locator": "repo:docs/specs",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/audit-never-started.md",
          "decision": "set-aside",
          "reason": "Different subject: recurring audit scheduling, not Codex session delivery."
        },
        {
          "ref": "repo:docs/specs/inbound-delivery-sacred.md",
          "decision": "reuse",
          "reason": "D3 reuses its routing: closed rows that are not agent messages go through notifyInboundLoss / planInboundLossNotices (originating topic, attention-topic fallback, loud log), grouped per conversation."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "dev:claim-check on the touched files plus gh search for prepared/never-started/inbound delivery. Open PRs touching SessionManager are verify groups or unrelated features. #3910 changes Telegram inbound custody labels (Delivered only on confirmed handoff), the nearest relative of D2. Searched again for SessionRefresh / missing rollout / first turn: #4118 (account swap keeps the worker's conversation) uses SessionRefresh for swaps, not first-turn recovery.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3910",
          "decision": "set-aside",
          "reason": "Telegram inbound status path; D2 labels agent-message (MessageRouter) transitions. Same principle, separate surface; no shared code."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4310",
          "decision": "set-aside",
          "reason": "Codex transcript record types the observer reads; it does not touch the rawInject wait, the prepared drain, labels or the submit marker. Lands independently."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4118",
          "decision": "set-aside",
          "reason": "Proactive account swap path; reuses SessionRefresh like D0 but recovers no never-started session."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "dev:claim-check, 72 h: verify groups and unrelated SessionManager fixes (#4361, #4323, #4303, #4284, #4280, #4269). CMT-2537 (pane sequencer and prepared FIFO) is the base this extends.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "repo:src/core/preparedDeliveryOrder.ts",
          "decision": "extend",
          "reason": "CMT-2537 prepared-FIFO drain and wait rules are kept; this adds the earlier-session close and the first-message pass beside them."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Studio registry only",
      "evidence": "Echo Bugs (topic 154487) owns CMT-2795; no other registered project owns Codex inbound delivery.",
      "locator": "evidence:studio-project-registry-20261206",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Maturation plan

- **test-agent-live:** live from the first build; every path runs in the three test tiers against a real SessionManager, state dir and SQLite ledger (the codexFollowupFixture helper), with the terminal boundary as the only fixture.
- **dev-agent-live:** live on this agent at the first restart after it lands, wherever Stage B is on. It corrects behaviour in a path that is already live; there is no switch, because each fix only stops a wrong outcome (a stuck session, a false label, a late typing, a false alarm).
- **fleet:** with the release that carries it, no flag. Agents without Stage B never reach these paths.
- **graduation criterion:** on the Studio and the M5, one week after the next restarts with Stage B on: no session refuses agent messages for more than 10 minutes without a restart or a report; every closed row has an intent and a closed line and its sender told (no unattributed report); no "injected" label on a row that stayed prepared.
- **dark-window:** none.
- **ladder:** not applicable: no staged rollout of its own, it rides the release train and a revert undoes it

## Non-goals
- A sender copy on another machine is not rewritten (see D3: the receiving machine's envelope is
  the authority).
- Offering the person a keep-or-cancel choice for each closed message: the closed rows were
  queued for sessions that have ended, and redelivering them into the new session is exactly the
  late-typing D3 prevents. The notice asks for a resend instead.
- Older active rows in a started conversation still block later rows until the observer
  resolves them, as today.

## Rollback
Revert the PR. Durable effects that stay after a revert: rows D3 closed stay `dispatch-failed`,
their envelopes stay `failed` with the reason, and envelopes already labelled "queued for
session X" keep that label. Every other change is in-process behaviour.

## Tests
Unit: `codex-never-started-restart`, `codex-never-started-policy`, `codex-ledger-honesty-cmt2795`,
`queued-not-typed-label-cmt2795`, `earlier-session-closeout-cmt2795`,
`injection-marker-live-line-cmt2795`, plus every existing test that reads the touched code
(including the self-action convergence ratchet). Integration: `codex-stale-rows-http-cmt2795`
(the HTTP status route shows the closed row) and `codex-never-started-recovery-cmt2795` (a
refused message restarts the session through the production wiring, and the next message is
typed). E2E: `codex-never-started-alive-cmt2795` (server startup wiring). Live-channel proof: this
corrects internal delivery bookkeeping; its user-visible outcome is checked live at the next
Studio and M5 restarts by reading the close log, the message envelopes and
`/sessions/inbound-delivery-status` (CMT-2805 and CMT-2817 already book those reads).
