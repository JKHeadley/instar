- **Harm:** An agent that wanted to avoid a notification sound had to leave a progress note out of the chat or send it with the usual alert. Skipping the note left a gap in the history.
- **Smallest change:** Let the agent request a quiet note with --quiet before the topic number. The server checks the message and the topic before asking Telegram to leave out the sound. The note still appears in the chat.
- **Left out on purpose:** An older script rejects the flag. An older server ignores the request and sends with the usual sound settings. Older waiting messages can still sound. An alarm written as ordinary prose can go unrecognized. The signed relay has a limit because on the signed way a machine that never had the person's message in its own log does not know of it.

# Side-Effects Review — Group: progress notes can arrive in Telegram without a sound

**Version / slug:** `group-quiet-telegram-progress-notes`

**Change class:** correction — corrects: observed: the reply script rejected a request for quiet delivery and the reply route had no way to request it — surface: Telegram progress notes

## Summary of the change

The reply script carries a quiet request in the existing message metadata. The server can decline it and return a reason. When it accepts, the reply route skips the team phone alert and asks Telegram for silent delivery.

## Composition

The single member is upgrades/side-effects/quiet-telegram-progress-notes.md, with its plain record upgrades/side-effects/quiet-telegram-progress-notes.eli16.md and its release fragment upgrades/next/quiet-telegram-progress-notes.md.

## Decision-point inventory

The server checks for buttons, an explicit request section, question punctuation, known alerts, unknown classifications and signs of a waiting person. A recent or unreadable time on a personal message in the inspected entries keeps sound on.

## 1. Over-block

A question mark followed by whitespace can keep sound on even in a quoted example.

## 2. Under-block

A recent message can fall outside the last 1,000 entries of a chat. An unmarked alarm or a request in plain prose can also escape recognition.

## 3. Level-of-abstraction fit

Simplest sound route: The reply route has both the outgoing message and the local evidence that someone may be waiting. The script alone cannot make that decision.

## Framework generality

Any agent using the updated reply script can request the same behavior.

## 4. Signal and authority

Only the boolean value true requests quiet delivery. The server decides whether to honor it. Existing delivery rules still apply. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Quiet delivery leaves a message in Telegram. The separate rules for filing automated notices without sending them still apply. The team phone callback is skipped for a delivery the route treats as quiet.

## 6. External surfaces

The reply route can return quietIgnored. The script explains the reason in one line. The chat gains no new controls.

## 6b. Operator-surface quality

The note remains readable in the usual chat. There is no new button, setting or action to take. The explanation goes to the sending agent.

## 6c. Delight the user

A person can catch up on routine progress at a convenient time without a sound for each quiet update. The chat layout stays the same.

- Screenshots: no visible change — the same note stands in the same place, only without a sound.

## 7. Multi-machine posture

When another computer receives the note through the reply route, it checks its own records and can return a reason. The signed relay sends a prepared request, so on the signed way a machine that never had the person's message in its own log does not know of it.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

An agent can keep a chat up to date quietly while the server checks for reasons to keep sound on. The planned comparisons on the old code expect the script to fail before it can deliver a quiet note into history, reach an older endpoint, explain a question or save the quiet request after a refusal. The route lacks the silent setting for a plain retry, a split note and a forwarded note. It gives no reason for keeping sound on for questions, health alarms, a person waiting across a restart, unreadable history or a full reply after an acknowledgment. The relay drops the reason when only the receiving computer knows someone is waiting.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The check runs during an existing send. It starts no recurring work and sends no follow-up message.

## Evidence pointers

tests/e2e/answer-buttons-alive.test.ts, tests/integration/telegram-reply-end-to-end.test.ts and tests/unit/relay-kind-forward.test.ts. The planned comparisons on the old code expect the script to fail before it can deliver a quiet note into history, reach an older endpoint, explain a question or save the quiet request after a refusal. The route lacks the silent setting for a plain retry, a split note and a forwarded note. It gives no reason for keeping sound on for questions, health alarms, a person waiting across a restart, unreadable history or a full reply after an acknowledgment. The relay drops the reason when only the receiving computer knows someone is waiting.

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

## Second-pass review

**Reviewer:** Telegram Parity, another session than the builder.

**Verdict:** PASS on the code, on 1 January 2027 (message 98e5db5a).

1. The first reading asked for one repair, and it is in: a person who wrote within the last two hours keeps the sound, also after a short first line. A time that cannot be read keeps the sound too.
2. The look into the chat history now covers 1,000 rows instead of 50. That equals the limit of the history the adapter keeps in memory, so a chat in memory reads no file.
3. Limit: more than 1,000 rows within two hours could still hide the person's message. The markers in memory usually cover that.
4. The reviewer read the source and the tests and ran no test. The results stand in the evidence.
5. The verdict covers a carry onto a newer base with the same own lines. That is what happened afterwards.
