# Progress notes can arrive in Telegram without a sound: side effects

**Change class:** correction — corrects: observed: the reply script rejected a request for quiet delivery and the reply route had no way to request it — surface: Telegram progress notes

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/core/TelegramRelay.ts, src/data/awareness/quiet-telegram-notes.md, src/messaging/NotificationSelectivityGate.ts, src/messaging/TelegramAdapter.ts, src/server/routes.ts and src/templates/scripts/telegram-reply.sh. Test file: tests/e2e/answer-buttons-alive.test.ts, tests/integration/telegram-reply-end-to-end.test.ts and tests/unit/relay-kind-forward.test.ts.

- **Harm removed.** An agent that wanted to avoid a notification sound had to leave a progress note out of the chat or send it with the usual alert. Skipping the note left a gap in the history.
- **Smallest change.** Let the agent request a quiet note with --quiet before the topic number. The server checks the message and the topic before asking Telegram to leave out the sound. The note still appears in the chat.
- **Left out on purpose.** An older script rejects the flag. An older server ignores the request and sends with the usual sound settings. Older waiting messages can still sound. An alarm written as ordinary prose can go unrecognized. The signed relay has a limit because on the signed way a machine that never had the person's message in its own log does not know of it.
- **Over-block and under-block.** Even a routine update may sound soon after a person writes.
- **Failure.** When the history scan is unavailable or inconclusive, the server keeps the normal sound setting. A refusal before delivery can leave the request in the existing waiting record.
- **Does the server wait?** The check uses local records. It adds no timer or model call.
- **Layer and authority.** Only the boolean value true requests quiet delivery. The server decides whether to honor it. Existing delivery rules still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** When another computer receives the note through the reply route, it checks its own records and can return a reason. The signed relay sends a prepared request, so on the signed way a machine that never had the person's message in its own log does not know of it.
- **External surfaces.** The reply route can return quietIgnored. The script explains the reason in one line. The chat gains no new controls.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** The reply script, route, forwarding code and delivery tests.
- **Found:** The adapter already accepts a silent option and the script already saves message metadata.
- **Difference:** The script can now request silence and the route can explain why it kept sound on.

## Constitution check

One completed run, 113 standards, five possible points, answered here. Nothing was changed for them.

- **Is the two-hour rule for the sound too rigid?** It can only keep a sound, never take one away. Without it a full answer could arrive unheard after a quick "looking into it". A note that sounds although it could have been quiet is what happens today.
- **Does the wording decide whether an alarm is silent?** The agent decides whether to ask for a quiet note. The check by wording is a floor beneath that decision: it can only bring the sound back. An alarm in plain prose can slip past the floor; the papers name that limit.
- **Does this invite routine status notes?** It does not change how often an agent may write; the existing rules for that stay. It only lets a note that is allowed arrive without a sound.
- **Does a second computer treat the same request differently?** The normal route asks the computer that holds the chat. On the signed route a computer that never had the person's message in its own log does not know of it. The papers name this limit.
- **Do existing installations get the new script?** Yes, by the normal update: the script is part of the files every update renews. Until then an older script refuses the flag and an older server sends with sound, so no message is lost.

## Framework generality

Any agent using the updated reply script can request the same behavior.
