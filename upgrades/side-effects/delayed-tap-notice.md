# Tell you when a tapped answer fails after the pop-up closes: side effects

**Change class:** correction — corrects: observed: a late failure notice was only recorded in the quiet feed — surface: Telegram answer buttons

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts and docs/notification-default-posture-baseline.json. Test file: tests/e2e/answer-buttons-alive.test.ts and tests/e2e/telegram-origin-runtime-lifecycle.test.ts.

- **Harm removed.** Someone could see that their answer was on its way, put the phone down and never learn that delivery failed.
- **Smallest change.** Use the existing message loss notice for the verified tap and check the question again before sending.
- **Left out on purpose.** A second failure within 15 minutes is not told again. This applies to identical notices in the same conversation. Device settings control sound. A typed message after a notice may leave the buttons visible unless it replies directly to the question.
- **Over-block and under-block.** An answer can still arrive after five minutes. The uncertainty message advises waiting for a reply.
- **Failure.** A failed send or a notice recorded without delivery leaves a diagnostic. No additional delivery attempt starts.
- **Does the server wait?** A slow tap gets a pop-up after five seconds. A definite refusal then triggers the failure message. An unresolved attempt gets one uncertainty message after five minutes.
- **Layer and authority.** Observing a tap does not confirm an owner instruction or change any notification settings. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The receiving adapter records the verified tap in its conversation before either delivery path can throw. The same number follows the notice to the final send.
- **External surfaces.** The existing Telegram conversation receives the notice. A failure leaves the question and buttons intact.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

## Seen before

- **Searched:** Both entry paths, the tap handler, notification selection and the final Telegram send.
- **Who calls it:** Direct polling and the forwarding route handle taps on the same question.
- **Reused:** The existing message loss category, the tap number and the check for an answered question.
- **Not used:** A general exception to quiet delivery or a change to the question text.

## Constitution check

The review checked 113 standards and raised four points.

- The fifteen-minute window belongs to the existing notification rule. This change leaves it intact. The five-minute uncertainty notice falls inside it. A later refusal after that notice does not trigger another request.
- The two diagnostic counters show missed sends. Zero alone cannot demonstrate delivery. Check a naturally occurring delayed failure against the outgoing Telegram receipt in the same conversation, without collecting the text. If there is no such attempt, record that delivery remains unverified.
- The lifecycle check exercises the final send using a substitute for Telegram. A real Telegram client and device sound remain unverified. Installation also requires the delayed-start trial.
- The adapter already records taps on normal ingress. Recording the verified tap before handoff lets the same rule check the same number if delivery throws early. A separate path would require changing that rule. For those early failures only, other notices about loss or transfer may now use the tap as a recent message. It grants no new permissions.

## Framework generality

A person who taps an answer needs to know when to try again.
