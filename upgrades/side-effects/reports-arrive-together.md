# Letters that ask nothing arrive together with the next one that does: side effects

**Change class:** correction — corrects: observed: read in the running system on 27 December 2026, a working session was woken for every letter from another session, also for each one that asks nothing, and each time it read its whole conversation again for one or two steps. — surface: when letters marked as a report reach a running session.

Tier 1. Runtime file: src/messaging/MessageRouter.ts, src/messaging/MessageDelivery.ts, src/messaging/MessageFormatter.ts, src/messaging/DeliveryRetryManager.ts, src/messaging/MessageStore.ts, src/messaging/types.ts, src/server/routes.ts, src/commands/server.ts, src/data/awareness/messages-reach-renamed-sessions.md, src/data/awareness/orders-come-back.md. Test file: tests/integration/message-starts-closed-conversation.test.ts, tests/integration/relay-asof-holder-skew.test.ts, tests/integration/standdown-leftover-reply.test.ts, tests/unit/message-formatter.test.ts, tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** Sessions of one agent write letters to each other. Many ask nothing: they only say that something is done. Each was typed at once, and each woke the session that got it. To take one step a session reads its whole conversation again, so ten small notes cost ten such readings.
- **Smallest change.** A letter marked as a report now waits for the next letter that is typed into the same running session. Both then arrive in one text, the waiting ones first, the oldest at the top, nothing shortened. Without such a letter they come after one hour at the latest, and always before their own time limit ends.
- **Left out on purpose.** A letter without the mark is typed at once, as before. So are critical letters, alerts and notices about a failed delivery, also with the mark. So is a letter whose sending program waits until it is typed. For a session that is not running today's rule stays. The shape of a single letter is not touched.
- **Over-block and under-block.** A session that would have liked to know something at once learns it up to an hour later. Whoever needs an answer, or knows that somebody waits for the letter, leaves the mark out. The reply line under every letter now says so.
- **Failure.** If the waiting cannot be written down, the report is typed at once, as before. If the text with the waiting reports is refused, they go on waiting.
- **Does the server wait?** Yes, on purpose: a letter marked as a report, one hour at most. The setting messages.reportHoldMinutes shortens that; 0 switches it off without a restart.
- **Layer and authority.** No authority changes. The mark is set by the sender and only says that nothing is asked. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A letter from another machine waits on the machine where its receiver runs. An older version there types it at once, as before.
- **External surfaces.** No page is changed. A sending session reads in the answer that its report waits, and until when.
- **Rollback.** Reverting types every report at once again. An older version finds the waiting ones in the state it already knows and types them within minutes.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that types a letter, every reader of a letter's state, the repeated tries, the start after a restart, and the closing of an order by a letter.
- **Reused:** the waiting state that letters for a sleeping conversation already have, and the look that runs for them. There is no second store and no timer of its own.
- **Found on the way:** an order was closed by its letter only once that letter was typed. A waiting report would have left its order open. The order now closes when the letter is sent.
- **Who waits for a typed report:** one place in the server goes on only when its letter was typed. That letter carries a mark of its own and never waits.
- **Restart:** what waits stands in the store and is found again.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named four points; all are answered here.

- **Bounded blast radius.** Right, and changed: the waiting reports no longer make one text of any size. Beyond 32000 characters they go into a text of their own, typed directly before. A test covers it. Each report also keeps its own size limit.
- **Judgment within floors (one hour, five minutes).** The hour is a setting that is read while the server runs, and 0 switches the waiting off. It bounds how old a note may get when nobody writes; it is no judgement about its words. The five minutes keep a report from ending unread: the look for waiting letters runs every two minutes.
- **No manual work (the mark).** The sending session sets the mark, not a person. Whether a letter asks something is best known to the one who writes it, and every letter names the mark in its reply line. A forgotten mark only means that the letter arrives at once, as today.
- **No deferrals (the look after the installation).** The look needs the installed server and cannot be made earlier. It is recorded as a task with a date and an owner outside this change. What can be proved before is proved by the tests.

## Framework generality

The same for every framework: the server holds and types the letters.
