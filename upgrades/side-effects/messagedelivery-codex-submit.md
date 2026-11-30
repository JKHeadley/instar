# Side-Effects Review — Agent messages into Codex sessions use the framework-aware submit

**Version / slug:** `messagedelivery-codex-submit`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `pending (independent reviewer arranged by the coordinator)`

## Summary of the change

Tier 1 (narrow bug fix, a revert fully undoes it). About 9 files: roughly 300 lines added (mostly tests and notes) and 45 removed from `src/commands/server.ts`. Effort: no spec review rounds (Tier 1, ELI16 + this artifact), zero commit attempts so far.

`POST /messages/send` (and the server's sender notices) type into a session through `MessageDelivery`, whose tmux operations were an inline object in `src/commands/server.ts`. Its `sendKeys` typed the text and pressed Enter once for every framework. Codex's TUI drops an Enter that lands before it has committed the typed text, so agent messages stranded in the Codex composer. The object moved verbatim into `src/messaging/messageDeliveryTmuxOps.ts` (`createMessageDeliveryTmuxOps`, with an injectable `exec` for tests), and `sendKeys` gained one branch: when `sessionManager.frameworkForSession(name) === 'codex-cli'` the sanitized text is handed to the existing public `SessionManager.sendInput` (the funnel into `rawInject` → `performTmuxInjectionEffect`). That path waits 1.5 s after a bracketed paste instead of 0.5 s, presses Enter twice, records the stranded-draft marker `StuckInputSentinel` uses, and runs the verify-injection ladder. Every other session (claude-code, unknown framework) keeps the exact old literal send plus one Enter. Kept: the `isConfinedWriteRefused` refusal first, `sanitizeTypedText` (SEC-137) on both branches, chunked literal send, the boolean return. No new SessionManager method was added. Two existing source-anchor tests (`confined-send-keys-chokepoints`, `terminal-control-bytes`) now point at the new file.

## Decision-point inventory

- `MessageDelivery tmux sendKeys` — modify — adds a framework branch choosing which existing typing path performs the keystrokes. It does not decide whether a message is delivered.
- `isConfinedWriteRefused` (D3 confined-write guard) — pass-through — still consulted first, unchanged.
- `SessionManager.rawInject` Stage B journal for codex-cli — pass-through — now also reached by agent messages to Codex sessions (see Interactions).

---

## 1. Over-block

No new block/allow surface on the Claude path. On the Codex path one narrow case can now return `false` where the old code typed blind: when Stage B inbound-delivery journaling is ACTIVE (it ships `unconfigured-dark`), `rawInject` refuses a Codex injection whose rollout baseline cannot be read, and MessageDelivery reports `outcomeUnknown` (not retried). Every other Codex injection already gets that refusal under Stage B, so this is intended consistency, not a new over-block. With Stage B dark (the default), no Codex input is refused that the old code typed.

---

## 2. Under-block

No block/allow surface added. Remaining miss: a single-line Codex message is typed with `send-keys -l` (no paste), so it gets the double Enter and marker but no 1.5 s wait. That is `performTmuxInjectionEffect`'s existing single-line behaviour (the wait belongs to the paste path), and the formatted A2A envelope is multi-line, so it takes the paste path. If Codex still eats both Enters, the stranded-draft marker with `StuckInputSentinel` and the verify-injection ladder are the backstop, which the old path never had.

---

## 3. Level-of-abstraction fit

Right layer. The framework-specific submit semantics already live in one place (`SessionManager.performTmuxInjectionEffect`); this change stops the delivery layer from keeping a second, framework-blind copy for Codex and reuses the public `sendInput` funnel, whose own doc names it the single in-process injection path. The Claude branch was deliberately not routed through `rawInject`, because that would change Claude behaviour (bracketed paste for multi-line text, the verify ladder's extra Enters, idle-clock reset), and Claude Code keystrokes must stay byte-identical.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] Yes, with brittle logic — STOP.

The framework check selects which existing keystroke sequence to send; it never blocks, filters or gates a message. The only refusals reachable are pre-existing authorities (the D3 confined-write guard, and Stage B's journal when active).

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The branch keys on an enumerable invariant (the session's recorded `INSTAR_FRAMEWORK`, `claude-code` or `codex-cli`), the same key `rawInject` already uses.

---

## 5. Interactions

- **Shadowing:** `isConfinedWriteRefused` still runs first; `rawInject` repeats its own confined check harmlessly. `sanitizeTypedText` runs before the hand-off and `rawInject` re-applies the same idempotent cleaning, so the typed text is identical.
- **Double-fire:** for Codex, the verify-injection ladder and `StuckInputSentinel` may both press a recovery Enter on a stranded agent message. That pair already coexists for every other Codex injection; an extra Enter against an empty Codex composer is a no-op.
- **Races:** `rawInject` updates the session's idle clock and the per-session stranded-draft marker map (the latest injection wins, so a newer agent message supersedes an older stuck one, as for user messages). Under active Stage B it serialises through the tracked physical-effect lease, so agent and user messages to one Codex session no longer type over each other; with an earlier delivery in flight the row is FIFO-queued and `true` is returned (custody is durable).
- **Feedback loops:** none. The framework lookup (`frameworkForSession`) is one cached `tmux show-environment` read per session; for Claude sessions it is the only addition, and it is a read, not a keystroke.
- **InputGuard:** not applied on this path before or after (`sendInput` bypasses it by design, matching the old direct typing).

---

## 6. External surfaces

- Other agents: agent-to-agent messages into Codex sessions now submit. No change for Claude Code sessions.
- Other systems, persistent state: nothing new. Under active Stage B, Codex agent messages get inbound-delivery journal rows like other Codex injections.
- Timing: a multi-line Codex delivery now spends about 1.8 s of synchronous waiting (1.5 s + 0.3 s) inside the send, the same cost every Codex inject already pays.
- Operator surface: no operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees is touched — not applicable.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: typing into a tmux pane happens on the machine that holds the session, and cross-machine messages are already relayed to the holder before `deliverToSession` runs. The stranded-draft marker is in memory, per machine, exactly as for every other Codex injection. No user-facing notices, no new durable state, no URLs. No status surface (`/status`, `/health`, `/capabilities`, `/channels`) changes.

---

## 8. Rollback cost

Pure code change. Revert the PR and ship a patch; no persistent state, migration or agent repair. After a rollback, Codex agent messages would strand again, as before this change.

---

## Conclusion

The change reuses the existing Codex submit path for agent messages and leaves the Claude Code keystrokes untouched, with tests recording the exact tmux sequence for both. One design choice came out of the review: Claude Code is deliberately not routed through `rawInject`, because that path would change its keystrokes. Clear to ship pending the second pass and the test run.

---

## Second pass

**Reviewer:** an independent subagent with no author context, which read the exact worktree diff on 29 Nov 2026 at 16:07 PT.

The reviewer concurred and left three minor, non-blocking notes:
1. Single-line Codex text gets the two Enters and the marker but no 1.5 s wait. This is existing `rawInject` behaviour; agent message envelopes are multi-line.
2. With Stage B FIFO custody active, a queued row returns `true` before anything is typed, so MessageDelivery reports delivered on durable custody. This matches SessionManager's own contract for that path.
3. The raw `execFileSync` moved into `src/messaging`, which the sync-spawn lint does not scan. The calls are unchanged and still bounded by 5 s timeouts.

The reviewer also confirmed the following:
- Non-Codex keystrokes are byte-identical to before.
- Framework detection reads the real `INSTAR_FRAMEWORK` variable and falls back to the old path when the variable is unknown.
- The Codex path reaches `rawInject`, so it gets the wait, the double Enter and the marker.
- Sanitizing is idempotent.
- The tests record real tmux call sequences, and the anchor tests still pin the refusal-first order.
- Every moved catch keeps its annotation.

**Concur.**

---

## Evidence pointers

- `tests/unit/message-delivery-codex-submit.test.ts` — real SessionManager, tmux mocked, exact call sequences for codex-cli (paste, `sleep 1.5`, Enter, `sleep 0.3`, Enter, marker), claude-code and unknown framework (old sequence, one Enter), SEC-137 cleaning, confined refusal, boolean contract.
- `tests/unit/message-delivery-tmux-ops-wiring.test.ts` — MessageDelivery built as server.ts builds it; a Codex delivery reaches `SessionManager.sendInput`; server.ts anchor.
- `tests/unit/confined-send-keys-chokepoints.test.ts`, `tests/unit/terminal-control-bytes.test.ts` — updated to the new file.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect (this is a runtime code defect) and no self-triggered controller added — not applicable.
