- **Harm:** A failed handoff could remove the buttons and show an answer as received. The person could believe the agent had an answer that never reached it.
- **Smallest change:** Wait for the outcome of the existing handoff and use that outcome to decide what the question says.
- **Left out on purpose:** A remote receipt confirms only the handoff. A later failure on that computer still follows the existing loss reporting path. The app path is unchanged.

# Side-Effects Review — Group: confirm a tapped answer only when it arrives

**Version / slug:** `group-confirm-tapped-answers`

**Change class:** correction — corrects: observed: a failed message handoff could still show an answer as received — surface: Telegram answer buttons

## Summary of the change

Distinguish delivery from a queued answer, a remote handoff and a failed tap.

## Composition

The single member is upgrades/side-effects/confirm-tapped-answers.md, with its plain record upgrades/side-effects/confirm-tapped-answers.eli16.md and its release fragment upgrades/next/confirm-tapped-answers.md.

## Decision-point inventory

Only successful delivery shows the answer. A command that was already handled is complete. An unsuccessful paste or start leaves a way to reply.

## 1. Over-block

A slow handoff can trigger a request to write the answer even if it later arrives.

## 2. Under-block

A remote computer can still fail after accepting the handoff. Its receipt is described only as on the way.

## 3. Level-of-abstraction fit

Simplest sound route: The same owner and source checks apply to every tap.

## Framework generality

People need to know whether their answer arrived, is waiting, or needs to be written out.

## 4. Signal and authority

No approval or command permission changes. A tap enters through the same authenticated path as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The callback claim prevents replay of the same tap. The question stays claimed while delivery settles. Accepted history closes it after a restart.

## 6. External surfaces

The existing question and pop-up show the outcome. No settings are added.

## 7. Multi-machine posture

A receipt from another computer means the answer is on its way. Only that computer can know whether it reached its session.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

An accepted handoff and delivery to a session are separate outcomes. To be looked at after the installation: check a naturally occurring answer against the delivery outcome without sending a second answer.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The deadline changes the notice only. It starts no new session or delivery attempt.

## Evidence pointers

tests/unit/session-telegram-inject.test.ts, tests/unit/session-manager-pending-inject-wiring.test.ts, tests/e2e/answer-buttons-alive.test.ts, tests/unit/answer-buttons.test.ts and tests/integration/telegram-forward-sentinel-intercept.test.ts. To be looked at after the installation: check a naturally occurring answer against the delivery outcome without sending a second answer.

## Seen before

- **Searched:** the direct polling path, the forwarding route, the session start and paste paths, the durable queue and the question history.
- **Who calls it:** the Telegram callback route and direct polling.
- **Reused:** the existing question history, callback claim, sender checks and session handoff.
- **Not used:** a second delivery attempt could repeat an answer that arrived late.

## Constitution check

One completed run on 28 December 2026 checked 113 standards and raised three points.

- The one-minute notice says delivery is uncertain. A late delivery updates the original question. The question stays claimed while the handoff is pending, including after that notice.
- A second written answer could cross a late delivery. The agreed wording asks the person to wait a few minutes first. A definite failure leaves the buttons available for a retry. The session monitor keeps any earlier typed message and receives no refused tap to replay.
- The installation checklist in tapanswer/owed-after-install.txt assigns the first naturally occurring example to Codex Builder Two. A controlled test cannot prove that Telegram accepts the buttons.

## Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

Operations read the change to the running session manager in src/core/SessionManager.ts. Previously a session restart could replay the first 200 characters of a refused tap. In a trial with a long question, this included part of the question alone. If a short question and its answer fit in those 200 characters, a second tap could deliver the same answer twice. A refused tap now leaves any earlier typed message waiting for recovery. A failed start removes its own pending first message, including on the fresh retry. The question stays open when delivery fails. The check after installation still needs a real tap. A button named exactly “Stop” can end the session while showing a failed tap and a separate stop receipt.

The combined release also needs the following tests. Any failure blocks publication.

- tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts
- tests/e2e/codex-session-lifecycle-reliability.test.ts
- tests/e2e/context-budget-sentinel-lifecycle.test.ts
- tests/e2e/documents-link-boundaries.test.ts
- tests/e2e/session-management-e2e.test.ts
- tests/e2e/session-output-route-branch-lifecycle.test.ts
- tests/e2e/threadline-mcp-http-alive.test.ts
- tests/e2e/whatsapp-message-routing-e2e.test.ts
- tests/integration/agent-owned-memory-spawn.test.ts
- tests/integration/agy-topic-resume-spawn.test.ts
- tests/integration/codex-spawn-wall-placement.test.ts
- tests/integration/cos-measured-restore.test.ts
- tests/integration/memory-privacy-peer-place-spawn.test.ts
- tests/integration/memory-privacy-spawn.test.ts
- tests/integration/resume-follows-account-spawn.test.ts
- tests/integration/secret-drop-store-first.test.ts
- tests/integration/session-build-context-respawn.test.ts
- tests/integration/session-resume-flow.test.ts
- tests/integration/subscription-pin-sessions.test.ts
- tests/integration/threadline/one-shot-run-holds-messages.test.ts
- tests/unit/a2a-inbound-id-ledger.test.ts
- tests/unit/app-dispatch-engine.test.ts
- tests/unit/codex-model-swap-wiring.test.ts
- tests/unit/engine-guard-spawn-path.test.ts
- tests/unit/feature-delivery-completeness.test.ts
- tests/unit/imessage-session-injection.test.ts
- tests/unit/inject-refuses-menu-pane.test.ts
- tests/unit/interactive-session-pin.test.ts
- tests/unit/modelTier-launchMechanisms.test.ts
- tests/unit/presence-proxy-replacement-session.test.ts
- tests/unit/refused-before-typing-cmt2792.test.ts
- tests/unit/resume-follows-account-dead-pane.test.ts
- tests/unit/session-manager-behavioral.test.ts
- tests/unit/session-manager-telemetry-env.test.ts
- tests/unit/session-manager-threadline-mcp-spawn.test.ts
- tests/unit/session-reap-detect.test.ts
- tests/unit/session-resume.test.ts
- tests/unit/spawn-resume-fallback.test.ts
- tests/unit/startup-death-restart-server-wiring.test.ts
- tests/unit/telegram-origin/session-manager-origin-lifecycle.test.ts
