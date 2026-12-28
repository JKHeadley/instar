- **Harm:** Sessions of one agent write letters to each other. Many ask nothing: they only say that something is done. Each was typed at once, and each woke the session that got it. To take one step a session reads its whole conversation again, so ten small notes cost ten such readings.
- **Smallest change:** A letter marked as a report now waits for the next letter that is typed into the same running session. Both then arrive in one text, the waiting ones first, the oldest at the top, nothing shortened. Without such a letter they come after one hour at the latest, and always before their own time limit ends.
- **Left out on purpose:** A letter without the mark is typed at once, as before. So are critical letters, alerts and notices about a failed delivery, also with the mark. So is a letter whose sending program waits until it is typed. For a session that is not running today's rule stays. The shape of a single letter is not touched.

# Side-Effects Review — Group: letters that ask nothing arrive together with the next one that does

**Version / slug:** `group-reports-arrive-together`

**Change class:** correction — corrects: observed: read in the running system on 27 December 2026, a working session was woken for every letter from another session, also for each one that asks nothing, and each time it read its whole conversation again for one or two steps. — surface: when letters marked as a report reach a running session.

## Summary of the change

Letters marked as a report wait for the next real letter to the same running session, one hour at most, and arrive with it in one text.

## Composition

The single member is upgrades/side-effects/reports-arrive-together.md, with its plain record upgrades/side-effects/reports-arrive-together.eli16.md and its release fragment upgrades/next/reports-arrive-together.md.

## Decision-point inventory

May this letter wait? Only when its sender marked it as a report, it is neither critical nor an alert nor a notice about a failed delivery, nobody waits until it is typed, and its receiver runs. The words in it are never looked at.

## 1. Over-block

A report that did matter comes later than before, by one hour at most.

## 2. Under-block

A sender who forgets the mark still wakes the session each time.

## 3. Level-of-abstraction fit

Simplest sound route: The change stands in the one place that already decides whether a letter is typed or waits, after the receiver is known and before anything is typed.

## Framework generality

The same for every framework: the server holds and types the letters.

## 4. Signal and authority

No authority changes. The mark is set by the sender and only says that nothing is asked. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The closing of an order by its letter no longer depends on the typing when a report waits. The notice about an unread letter counts from the typing, so the waiting does not count. A sleeping conversation keeps its own rule.

## 6. External surfaces

No page is changed. A sending session reads in the answer that its report waits, and until when.

## 7. Multi-machine posture

A letter from another machine waits on the machine where its receiver runs. An older version there types it at once, as before.

## 8. Rollback cost

Reverting types every report at once again. An older version finds the waiting ones in the state it already knows and types them within minutes.

## Conclusion

One wake where there were several, and every word still arrives. To be looked at after the installation: one report between two sessions, then a letter: both must arrive in one text. After that for one day: how often a session is woken for one or two steps, and the longest time a report waited, which must stay at one hour or less.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every waiting report ends at one of three points: with the next letter, after an hour, or five minutes before its own time limit. One text of waiting reports holds 32000 characters; more go into a second one.

## Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts, tests/integration/relay-asof-holder-skew.test.ts, tests/integration/standdown-leftover-reply.test.ts, tests/unit/message-formatter.test.ts, tests/e2e/orders-come-back-alive.test.ts. To be looked at after the installation: one report between two sessions, then a letter: both must arrive in one text. After that for one day: how often a session is woken for one or two steps, and the longest time a report waited, which must stay at one hour or less.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the difference after the repair on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head ebceb1c1aab976619eb7d253289c1024f569aa92

1. The reader found one letter whose sending program goes on only when it was typed. It would have waited like any report. It now carries a mark of its own and is typed at once; a case takes the real call through a real router.
2. The reader asked for one clause in the reply line and in the two guides: the mark is right only when a letter asks nothing and nobody waits for it. It stands there now.
3. A text that was surely not typed leaves its reports waiting. When that cannot be known, the sender is told and nothing is typed twice. The reader judged this right.
4. A session without a conversation number that restarts within the hour keeps today's rule. Accepted.
5. The upper size of one text, with further texts typed directly before, was read and found right.
6. A run then found one fault: a report that came because its hour was over stood after the newer ones. All reports of one text now stand in the order of their age. The reader read this difference on 27 December 2026 and passed it.
7. One line of a test took "left for the other machine" for "delivered". The line is out; the case still shows waiting and arrival on the other machine.
