# A refused message is reported as refused (plain-English overview)

**Change class:** correction — corrects: observed: a message refused by a Codex session before anything was typed (rollout baseline unavailable, delivery journal unavailable, confined pane, shutdown) reached its sender as "outcome unknown: tmux did not confirm the injection; the message may have arrived", so the sender could not tell a certain refusal from a possible arrival (Chief of Staff class list of 5 Dec, item h) — surface: `src/messaging/MessageDelivery.ts` failure report for a refused send

When an agent sends a message to a Codex session and that session refuses it before typing anything, for example because it cannot check its own conversation file, the sender used to be told "the message may have arrived". That was wrong: nothing was typed. Now the sender is told the message was refused. When typing may have started and then failed, the old "may have arrived" wording stays, because then it is true. A test checks both kinds of failure.

## Seen before

- **Searched:** earlier fixes to delivery wording.
- **Found:** 2026-12-05, a fix so a queued message reads "queued, not typed".
- **Differs:** that fixed the success wording; this fixes the refusal wording.
