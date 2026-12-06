# Side-Effects Review — Codex never-started sessions, stale queued rows, honest delivery labels

**Version / slug:** `codex-never-started-ledger-honesty`
**Date:** `2026-12-06`
**Author:** `Echo (Echo Bugs session)`
**Second-pass reviewer:** `cross-model codex-cli (gpt-6.2-astra) during convergence; independent second-pass reviewer on PR #4367 (see the end of this artifact)`
**Change class:** `Change class: correction — corrects: CMT-2795 — surface: Codex sessions that never started now restart and receive agent messages; stale queued messages are closed and their senders told instead of being typed days late; a queued message is labelled queued, not injected`

## Summary of the change

Tier 2 (inbound dispatch and durable ledger rows). Five fixes from the 5 Dec 2026 Studio evidence (spec `docs/specs/codex-never-started-ledger-honesty.md`).
- **D0:** a Codex session with no rollout id that refuses a message is restarted through `SessionRefresh`. The rule is bounded by the pure `codexNeverStartedDecision`: once per 6 h and three times until the session starts, then it reports once and stops. It is registered as self-action controller `codex-never-started-restart`.
- **D1:** a session's own first message is no longer deferred behind the conversation's unanswered rows. This applies only when every such row predates the session's start and nothing is in flight for the pane or conversation. A first message that still has to wait arms a recheck chain that restarts the session within the bounded policy with no further ingress; the drain re-arms it after a server restart.
- **D2:** a message the queue accepted without typing is labelled "queued for session X … not typed yet".
- **D3:** the prepared drain closes rows queued more than 15 min before the running session started. Each close writes an audit line. The agent message's envelope is marked failed with the reason (new transition `delivered → failed`), only when it is verifiably the envelope queued for that session; every other close gets one grouped notice per conversation through the existing inbound-loss router (originating topic, then attention topic, then a loud log), recorded as sent. Each close writes an intent line before and a confirmation line after the ledger transition; boot replays confirmed closes only, and reports a close it cannot attribute.
- **D4:** the submit marker skips a leading banner, and only the live input line counts.

Files:
- `src/core/SessionManager.ts`
- `src/core/codexNeverStartedPolicy.ts` (new)
- `src/messaging/{MessageDelivery,MessageRouter,DeliveryRetryManager,messageDeliveryTmuxOps,types,earlierSessionCloseout}.ts` (`earlierSessionCloseout.ts` is new)
- `src/commands/server.ts`
- `src/testing/selfActionRegistry.ts`
- tests

Not edited: `InboundDeliveryStore` (Stage-B certified); SessionManager is excluded from the certified set.

Proportion:
- About 11 src files and roughly 400 LOC of source, plus tests.
- Two spec review rounds.
- One commit attempt at the time of writing.

## Decision-point inventory

- `rawInject` FIFO deferral behind other active rows (`hasOtherActiveDispatch`). Modify: the pre-rollout first message may pass rows that predate the session, when nothing is in flight.
- Prepared drain (`dispatchPreparedInboundDeliveries`). Modify: it closes rows from an earlier session before the existing rollout-id check.
- `noteCodexNeverStarted`. Add: the restart signal, bounded by the policy.
- `isMarkerStuckAtPrompt` / `extractInjectionMarker`. Modify: the live line only, and the banner is skipped.
- Message delivery labels. Modify: the label text only; the phase stays `delivered` for queued messages.

---

## 1. Over-block

- D3 closes a still-wanted message that was queued more than 15 minutes before a restart.
  - Its sender is now told: the envelope is marked failed with "resend it if it is still needed", and the Telegram conversation gets a notice.
  - A message queued within 15 minutes of the restart is still typed.
- D4 may miss a stuck draft whose live input line is not the lowest prompt line, for example a TUI that draws a prompt character below the input.
  - Today's Claude, Codex and Gemini layouts put the input lowest.
  - The pi rule-sandwich branch is unchanged.

## 2. Under-block

- An unanswered row created during the current session still blocks that session's first message. This is deliberate, to avoid a double first message after a process stops mid-submit.
- Rows whose transcript state is `unknown` are not in `observableDeliveries`, so D1 does not consider them. They cannot be answered in a blank pane either.
- After three restarts a session that never starts stays refused. A DegradationReporter entry names it.
- Sender notification for D3 updates the envelope on the machine running the session. A sender copy on another machine is not rewritten: the relay acknowledgment already said it reached the receiver.

## 3. Level-of-abstraction fit

- Dispatch policy stays in SessionManager, beside the CMT-2537 rules (`preparedDeliveryOrder.ts`). The certified store is used only through its existing transitions.
- The restart decision is a pure policy module. The server acts through the existing refresh path.
- Labels live in the message layer that writes them.

## 4. Signal vs authority compliance

- D0 is a signal (an event) with a bounded acting path. SessionRefresh keeps its own refusals.
- D1 and D3 are dispatch-policy decisions over exact ledger facts (state, createdAt, the session's startedAt, and in-process in-flight state). No brittle text check holds blocking authority.
- D4 is a detector feeding the existing recovery ladder. It never blocks a message.

## 4b. Judgment-point check

No new static heuristic at a competing-signals point. The fixed values have their bases and counterexamples in the spec's `## Decision points touched`:
- the grace of 120 s;
- the re-flag window of 6 h;
- the limit of 3;
- the keep-window of 15 min.

D1, D2 and D4 are invariants over enumerable domains.

## 5. Interactions

- CMT-2537 FIFO: unchanged for started sessions. The test "a later message … still waits" pins it.
- StuckInputSentinel: it shares `extractInjectionMarker`, so recorded markers and verification markers stay aligned.
- DeliveryRetryManager:
  - A queued message stays `delivered`, so nothing retypes it.
  - The `failed` phase is terminal there (no retry, and expiry archiving skips it).
- The supersession notice (`inboundDeliveryNotice`) is separate. The close notice reuses `notifyInboundLoss`, grouped per conversation over a 2 s window, so a batch close sends one message with the count and drops none; sent rows are recorded so a restart resumes only the untold ones.
- The never-started restart and Telegram-ingress respawn can both fire. Each goes through SessionRefresh, which refuses a refresh already in progress.

## 6. External surfaces

- Agent messages can now end `failed` from `delivered`, with a plain reason. This adds `['delivered','failed']` to `VALID_TRANSITIONS`.
- A Telegram conversation can receive: "A message sent before this conversation restarted was never typed into the new session…"
- Transition reasons for queued messages change text.
- New logs `.instar/logs/stale-prepared-closeout.jsonl` (intent and closed lines per close) and `.instar/logs/stale-prepared-closeout-notified.jsonl` (rows whose notice was sent); both replayed at boot.
- New degradation features `SessionManager.codexNeverStarted` and `codex-lifecycle.earlierSessionCloseout` (unattributed closes).
- Scrape-parser registry gains `isMarkerStuckAtPrompt` with a real captured Codex pane (`tests/fixtures/captured/codex-pane-sent-banner/`, conversation text filled same-length).
- New degradation feature `SessionManager.codexNeverStarted`.

## 6b. Operator-surface quality

Not applicable: no dashboard, approval or form file is touched.

## 6c. Delight the user

Not applicable: no screen file is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

- **D0, D1, D3 and D4: machine-local by design.** They act on the local tmux pane and the local ledger rows, which are owned per machine with owner epochs. The existing transfer rules (export/claim) are unchanged.
- **D2: replicated.** The labels and failed outcomes ride the existing message-store envelopes and relay.
- **Notices:** the Telegram notice is sent by the machine that owns the conversation's session. Only that machine closes its rows, so there is one voice.
- **Durable state:** closed rows stay with the machine's ledger, and nothing strands on topic transfer. Exported live rows are not `prepared` rows of this drain's local owner check.
- **No URLs. Status surfaces:** `/sessions/inbound-delivery-status` counts now show closed rows as `dispatch-failed`. That count is per machine, as before.

## 8. Rollback cost

- **Fix:** revert and ship the next patch. There is no migration.
- **Persistent state that remains after a revert:**
  - closed rows stay `dispatch-failed`;
  - their envelopes stay `failed` with the reason;
  - labels already written stay.
- **Visible change on rollback:** none, beyond the old behaviour returning.

## Phase 5 second pass

The fork that built this cannot spawn a subagent. In its place, the independent read was the cross-model reviewer (codex-cli gpt-6.2-astra) plus the code-backed Standards-Conformance Gate, on both rounds.

Rounds 1-5 raised design findings, each addressed in the next round:
- the D2 attribution;
- D3 identity and sender notice;
- the D0 bound;
- fixture realness;
- end-to-end recovery evidence;
- (rounds 3-5) the close-log ordering and confirmation, recovery of a queued first message with no further ingress and across the cooldown, reuse of the inbound-loss router, durable notice resume, and verifying a message id against the envelope queued for that session.

The round-2 verdict is recorded in `docs/specs/reports/codex-never-started-ledger-honesty-convergence.md`. Its change-class judgment: correction (no switch added or turned on).

## Conclusion

The review moved three things:
- D3 from silent close to close-and-tell-the-sender;
- D1 from idleness to identity;
- D0 from a four-a-day forever restart to a converging bound of three.

The fixture-realness standard is answered with a real captured Codex pane, conversation text filled same-length. Measured against the 69 Studio rows, the rule closes 49 (sessions since replaced) and keeps 20 (queued during the sessions still running). The change is clear to ship once the focused tests pass.

## Accepted trade-offs and tracked gaps (added after the independent second pass)

- **Trade-off, D3 can close a message that was current when it was queued.**
  - Two ways this happens:
    - A row that waited behind a long turn and whose session was then refreshed is closed once it is more than 15 minutes older than the new session.
    - A second never-started restart closes the first message the first restart was meant to deliver.
  - In both cases the message is closed, never typed. Its sender is told: the agent message is marked failed with the reason, or the conversation gets the grouped "never typed" notice.
  - The alternative is to type messages into a session that was replaced. That is the late typing this change exists to stop, so the close is the accepted outcome.
- **Tracked gap: a sender on another machine.**
  - D3 corrects only the envelope on the machine that ran the session. A sender whose copy lives on another machine keeps `delivered` with the relay acknowledgment, and is not told.
  - Carrying a terminal outcome back across machines is the same machine-crossing evidence problem CMT-2822 works on for emergency-stop records.
  - It needs its own commitment. The Echo Bugs coordinator is opening one. <!-- tracked: CMT-2822 -->

## Second-pass review (independent reviewer, on PR #4367 head 6cb4309e)

**Concern raised:** four items. Resolutions are in follow-up commit "fix(codex): retry-lane queued reason, multi-line live input, review record (CMT-2795)".

1. **Confirmed, fixed.**
   - The close attributed an envelope only when a transition reason started with `queued for session <name>`. The retry lane writes `Retry attempt N: queued for session <name>, not typed yet`, so a retry-lane message closed by D3 stayed `delivered` and its sender was never told.
   - Now `queuedForSession()` matches both writers with a delimiter check: `(^|: )queued for session <escaped name>` followed by space, comma, colon or end. So `echo-a` never matches `echo-ab`.
   - Tests cover the retry-lane reason, the redirected form and the prefix collision.
2. **Tracked, not built here.** A sender on another machine keeps `delivered`. See the tracked gap above, CMT-2822 and the new commitment the coordinator is opening.
3. **Fixed.**
   - The live input was "the last line containing a prompt character", so a multi-line draft quoting `›` or `❯` moved the live line, and a stuck message read as submitted.
   - Now only lines that start with a prompt character (after spaces and box borders) are prompt lines. The marker counts on the live prompt line, on the line after it, or on an earlier prompt line in the same run of non-blank lines that reaches the live prompt. History is separated from the input by blank lines.
   - Tests:
     - a history `› ━━━` line stays not stuck;
     - a stuck multi-line draft with quoted `›`/`❯` lines reads stuck;
     - the plain stuck case;
     - a mid-line `›` is not a prompt line.
   - The real captured pane test still passes.
4. **Documented.** The D3 trade-off is stated above.

**Change class:** the correction line is unchanged; the follow-up commit stays within the same correction.
