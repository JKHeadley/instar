<!-- bump: patch -->
## What Changed

When a never-silent notice ("your message hasn't been answered yet") could not be posted, the watcher used to resend it on every 15-second sweep with no limit, and every try counted as a separate failure. One stuck notice produced 33 failure rows, which drove the feature's measured error rate to 53%. It also had only one way to reach anyone: the chat that was failing. (Spec `docs/specs/never-silent-notice-delivery.md`, CMT-2078.)

- **A durable record for each failed notice.** The record is saved on its incident and holds only the inputs needed to draw the notice again, never the text or the ask button's token. The notice is redrawn on every attempt, so it covers whatever is still waiting.
- **Bounded attempts.** A failed notice gets three quick attempts (0 s, 30 s and 150 s). It is then parked and retried later at widening gaps (10 minutes, doubling up to 6 hours), sooner when the same chat service shows it works again.
- **A deleted topic** counts as "gone", not as a failure. A closed topic, an archived channel, or a bot removed from the group still counts as a failure.
- **A second route.** When the chat can't be reached, one push goes to the owner's phones: "A message in one of your conversations hasn't been answered, and I couldn't post an update there." It is an information alert, not a Needs-you card, and it is limited to one per conversation every 6 hours and six per machine per day. Sends are batched once per sweep and survive a restart. A slow but working conversation never buzzes a phone.
- **One measured outcome per notice**, keyed by notice and written so that a crash can't lose it: posted, owner told, push queued, push handed to another machine, chat gone, or nobody reachable. Only the last is counted as an error.
- **A per-platform brake.** When the transport itself fails in several chats at once, new notices go straight to one push instead of each waiting out a send timeout.
- **Ownership.** A machine stops speaking for a conversation only when another machine has clearly taken it over and nothing is waiting on this machine.
- **The incidents page** (`GET /never-silent/incidents`) now shows a `delivery` summary and each incident's pending notice, and no longer serves the ask button's token.
- The deleted-topic text checks used by the lifeline sentinel and token-burn alerts now share one helper, with their behaviour unchanged.

## What to Tell Your User

If the agent can't post its "I haven't answered yet" note in a chat, for example because that chat or Telegram itself is having trouble, it no longer keeps trying silently. After a couple of minutes your phone gets one alert saying a message in one of your conversations hasn't been answered. The agent keeps trying the chat in the background and posts there once it works again. You'll get at most one such alert per conversation every few hours.

## Summary of New Capabilities

- A failed never-silent notice is retried with a limit, and then reaches the owner's phone once.
- Every notice ends in exactly one recorded outcome, so the feature's error rate counts real misses, once each.

## Evidence

- Unit: `tests/unit/neverSilent-notice-delivery.test.ts`, `tests/unit/neverSilent-watcher.test.ts`, `tests/unit/mobile-push-notify-info.test.ts`, `tests/unit/topicGone.test.ts`, plus unchanged neighbours (mobile-push, mobile-push-fcm, burn-alert-delivery, sentinel-consolidated-send, telegram-egress-boundary).
- Integration: `tests/integration/never-silent-routes.test.ts` (delivery summary served; no ask token).
- E2E: `tests/e2e/never-silent-alive.test.ts` (production wiring).
- Side effects: `upgrades/side-effects/never-silent-notice-delivery.md`.
