# Confirm a tapped answer only when it arrives: side effects

**Change class:** correction — corrects: observed: a failed message handoff could still show an answer as received — surface: Telegram answer buttons

Tier 1. Runtime file: src/core/SessionManager.ts, src/commands/server.ts, src/server/routes.ts, src/messaging/TelegramAdapter.ts and src/messaging/answerButtons.ts. Test file: tests/unit/session-telegram-inject.test.ts, tests/unit/session-manager-pending-inject-wiring.test.ts, tests/e2e/answer-buttons-alive.test.ts, tests/unit/answer-buttons.test.ts and tests/integration/telegram-forward-sentinel-intercept.test.ts.

- **Harm removed.** A failed handoff could remove the buttons and show an answer as received. The person could believe the agent had an answer that never reached it.
- **Smallest change.** Wait for the outcome of the existing handoff and use that outcome to decide what the question says.
- **Left out on purpose.** A remote receipt confirms only the handoff. A later failure on that computer still follows the existing loss reporting path. The app path is unchanged.
- **Over-block and under-block.** An answer that arrives after a minute may cross a written reply. A timeout never resends a tap.
- **Failure.** A refused tap leaves the buttons available. It never replaces an older typed message awaiting recovery. A failed start removes the pending first message for that tap so a later restart cannot retry it. An eventual success closes the question and keeps the history used after restart.
- **Does the server wait?** A short acknowledgement goes out after five seconds when necessary. After one minute without a result the notice says delivery is uncertain.
- **Layer and authority.** No approval or command permission changes. A tap enters through the same authenticated path as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A receipt from another computer means the answer is on its way. Only that computer can know whether it reached its session.
- **External surfaces.** The existing question and pop-up show the outcome. No settings are added.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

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

## Framework generality

People need to know whether their answer arrived, is waiting, or needs to be written out.
