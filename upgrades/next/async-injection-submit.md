<!-- bump: patch -->
## What Changed

Delivering a message into a session no longer freezes the server (CMT-2537, spec `docs/specs/async-injection-submit.md`).

- The short wait between typing a message into a session's terminal and pressing Enter (0.5 s for Claude Code, 1.5 s for Codex, 0.3 s between Codex's two Enters, 0.15 s in the last stuck-input recovery step) used to be a synchronous `/bin/sleep` on the server's only thread. On one agent that added up to about 516 seconds of frozen server a day. The waits are now timers: the server keeps working and presses Enter when the timer fires. The keys pressed and the wait lengths are unchanged.
- A new per-session queue (`InjectionSequencer`) keeps the guarantee the frozen thread used to give: no other write reaches a session between a message's paste and its Enter. A second message, a peer-agent message, a key press (Escape, dashboard keys, auto-approve) or the operator's interrupt waits a fraction of a second for the Enter and then lands, in order. Other sessions are never delayed. At most 8 writes wait per session; beyond that the write is refused so its caller keeps it.
- A queued write re-checks its session first: if the session ended or was replaced, the write is dropped and reported, never typed into the new session. Accepted writes still waiting at shutdown get up to 3 seconds to submit.
- Codex deliveries keep their durable journal and lock: the lock is held until the Enter has been pressed, re-checked before every delayed key, and the journal's interrupted-effect repair waits while a delivery is still being submitted instead of mislabelling it. The Stage-B certified journal code itself is unchanged.
- The stuck-input sentinel and the injection verifier treat "a message is being submitted right now" as a reason to look again shortly, not as a failure.

## What to Tell Your User

Your agent stops freezing for a moment every time a message reaches one of its sessions, so the dashboard, the app and the agent's background checks should respond faster. Messages still arrive in the same order and the same way. Nothing to do.

## Summary of New Capabilities

- Message delivery into sessions runs without blocking the server; writes to one session are queued in order behind its in-flight message.

## Evidence

- Unit: `tests/unit/InjectionSequencer.test.ts`, `tests/unit/session-inject-async-submit.test.ts`, `tests/unit/TrackedPhysicalEffectDispatcher-staged.test.ts`, `tests/unit/preparedDeliveryOrder.test.ts` (conversation order), plus the updated `message-delivery-codex-submit`, `session-multishot-recovery`, `session-injection-verify`, `SessionManager-injection` and `session-manager-pending-inject-wiring` tests.
- Live, after deploy on Echo: `logs/sync-calls.jsonl` sleep rows from SessionManager and `/health` eventLoop p99, before and after (reported on CMT-2537).
- Side effects: `upgrades/side-effects/async-injection-submit.md`.
