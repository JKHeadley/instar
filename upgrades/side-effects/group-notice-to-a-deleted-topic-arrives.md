- **Harm:** the Lifeline topic is the place an agent writes to when it has no better one. If somebody deletes that topic, Telegram refuses each message to it. Between 20 November and 28 December 2026 this was seen 22 times, and every one of these messages was lost. The check at the start did not notice it, because it sends only a "typing" signal, and that can pass where a real message is refused.
- **Smallest change:** when Telegram refuses a message because the Lifeline topic is gone, that same message goes once to a living topic: the one for alerts that the agent already has, and only without one to a new topic. Later messages go there directly.
- **Left out on purpose:** not part of this change are messages with pictures or files, messages to any other deleted topic, and one number for all machines; these stay as they are, and so do every other refusal and every unclear outcome.

# Side-Effects Review — Group: a notice to a deleted Telegram topic reaches a living one

**Version / slug:** `group-notice-to-a-deleted-topic-arrives`

**Change class:** correction — corrects: observed: between 20 November and 28 December 2026 messages sent to a deleted last-resort Telegram topic were refused 22 times and lost — surface: notices that use the Lifeline topic in Telegram

## Summary of the change

All messages to the Lifeline topic go through one function. It acts only on a refusal that says the topic is gone, so the message cannot have arrived. With the send store that reason comes as a class beside the error, never as the words of Telegram. The refused message itself is the proof that the other topic lives; then the new number is saved, and the old one beside it.

## Composition

The single member is upgrades/side-effects/notice-to-a-deleted-topic-arrives.md, with its plain record upgrades/side-effects/notice-to-a-deleted-topic-arrives.eli16.md and its release fragment upgrades/next/notice-to-a-deleted-topic-arrives.md.

## Decision-point inventory

One, by a fixed rule: Telegram refused with status 400 and its reason is sorted as a missing topic. Any other answer changes nothing.

## 1. Over-block

None. The change refuses nothing that was sent before.

## 2. Under-block

A message with a picture or a file does not start the repair. An answer of Telegram without the usual words for a missing topic does not either.

## 3. Level-of-abstraction fit

Simplest sound route: the one function through which the Telegram program sends text.

## Framework generality

The change lies in the Telegram program of the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

It can choose another topic of the same chat for a refused message and make one system topic. It cannot stop, change or repeat a message that may have arrived. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The notice about stuck sessions had a repair of its own for a deleted topic. It no longer tries a second time after this one; for a closed topic it still does. The start check no longer renames the topic, because it can now be one of the person.

## 6. External surfaces

The Lifeline topic and the alerts topic in Telegram.

## 7. Multi-machine posture

The machine that sends makes the repair. Only the machine that serves may make a new topic, so two machines never make one together. Each machine keeps its own number, as before.

## 8. Rollback cost

Revert the commit. The saved number of the living topic stays and works with the older version; the list of old numbers is ignored by it.

## Conclusion

With the real send store and an invented Telegram, a message to a deleted topic arrives once in a living one. Nothing more is sent while the topic lives. After a refusal the message is tried at the next known topic, and only as long as that one is gone too. It arrives once, and no check runs in the background.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A further new topic is asked for only after a message has arrived in the last one, so a lasting fault makes one topic and not many. The entry in the health view ends when a later message finds a place.

## Evidence pointers

tests/unit/TelegramAdapter.test.ts, tests/unit/telegram-origin/transport-deadlines.test.ts, tests/unit/sentinel-consolidated-send.test.ts, tests/unit/server-down-notification-rate-limit.test.ts. Nothing more is sent while the topic lives. After a refusal the message is tried at the next known topic, and only as long as that one is gone too. It arrives once, and no check runs in the background.

## Seen before

- **Searched:** every place that sends to the Lifeline topic, the send store, the program that keeps the agent alive, and open pull requests on the same files.
- **Found:** one kind of notice had a repair of its own. It read the words of the refusal, and with the send store switched on those words never arrive, so it could not start.
- **Reused:** the way Telegram refusals are sorted already, the one alerts topic, and the way a system topic is made.
- **Not a repeat:** eight cases fail without this change.
- **Honest limit:** shown with an invented Telegram. The topic is found missing with the first message, not at the start.

## Constitution check

One completed run on 28 December 2026 at 12:26 Pacific, 113 standards, four possible points. One led to a repair, three are answered.

- **Does a lasting fault keep making new topics (Capacity Safety, No Unbounded Self-Action)?** In one rare case it could have: a new topic that refused its first message as well would have been followed by another one with every notice. Repaired: until a message has arrived in the new topic, no further one is asked for. A case holds that.
- **What if the alerts topic is gone too (Judgment Within Floors)?** Then the message goes on to the newest Lifeline topic the agent already has, and only without one to a new topic. The record spoke of one further send; it now says what the code does. The only limit is that nothing is sent again after an answer that is not a clear refusal.
- **Every machine keeps its own number (Always a Multi-Machine Entity)?** Yes, as before this change. The number stands in the settings of each machine. A machine with an old number notices it with its first refused message and repairs it in the same way, so that message arrives too.
- **May the people in the other topic read the message (least revelation)?** Both are topics of the same Telegram group with the same members. The message goes to nobody who could not read it in the first one.

## Second-pass review

**Reviewer:** Small Failures, a session that found the fault and wrote the order, but none of the code, the cases or this record, read it on 28 December 2026.

**Verdict:** PASS

1. The first reading stopped the change. With the send store switched on, a refusal arrives without the words of Telegram, so the repair would never have started, and all cases were green on a way that is not used. The error now carries the class of the refusal, and a case runs through the real store.
2. Numbers the topic had before are kept beside the present one, so an answer to an older one still arrives after a restart.
3. A second send happens only after a refusal that says the topic is gone. Any other refusal and every unclear answer end there.
4. A living topic that already exists comes first. A new one is made only without it, by the serving machine only, and never twice.
5. No topic is renamed any more, and no text of a message is written into a log.
6. Twelve planned cases fail without the change.
7. Another builder, who wrote none of it either, read the change once more and asked for three things: no topic of the issues group, which other people read; a case with a serving machine and a standby at the same moment; and proof that a lost answer brings no second send. All three have cases now. The last one needed no code, because the send store ends the send there. That builder passed the code by reading; the tests ran separately.
