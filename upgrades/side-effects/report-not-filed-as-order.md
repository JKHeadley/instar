# Side-Effects Review — a report that mentions a time is no longer filed as an order

**Version / slug:** `report-not-filed-as-order`
**Date:** `2026-12-13`
**Author:** `Echo (Token Pacing)`
**Second-pass reviewer:** `independent non-author read (see below)`

## Summary of the change

Tier 1 (a revert fully undoes it). New module `src/server/orderCaptureSpeech.ts` (`notAnOrder`); `src/server/routes.ts` calls it inside the existing `orderCaptureFromSend` after a future time is found, and `POST /messages/send` accepts an optional boolean `report`; `src/messaging/MessageFormatter.ts` adds one sentence to the same-agent reply hint. One unit test file and two cases in the orders route test.

**Change class:** correction — corrects: observed: on 13 Dec 2026 reports between sessions that quoted a time were recorded as unconfirmed orders on the receiver (the Compass quoting the Chief's deadline to Throughput; builders' own hand-over times to Turns; the Chief's own reports) — surface: a report, the sender's own promise or a quoted deadline set by someone else is no longer filed as the receiver's order

Before: any handoff or request whose body held a future "by/before <time>" became an unconfirmed order on the receiver, unless the receiver was the Chief. Every same-agent reply hint tells sessions to answer with type `handoff`, so reports carrying a time were filed as orders the receiver never owed, making the late-and-unanswered order count wrong and burying owed work (ledger row B14). Now a message marked `"report": true` is never captured, and otherwise EVERY dated sentence is judged in order: the first one that is an ask is recorded, skipping a sentence that is the sender's own future promise ("I'll / I will / we will ... by", unless it asks "I'll need ...") or that attributes the time to someone else (ruled, said, says, set by, asked, decided, according to). A sentence that addresses the receiver ("you", "your") or says "please" is never skipped. A message with no excluded sentence is captured exactly as before (the first dated sentence).

## Decision-point inventory

- `notAnOrder` (new): report flag → not an order; second person or "please" → always an order; own-promise pattern without "I'll need/want/expect ..." → not an order; attribution cue → not an order; otherwise → an order.
- Capture loop (routes.ts): report → nothing; otherwise each sentence from `splitSentences` is run through `detectPromisedTime` and `notAnOrder`, and the first dated ask is recorded. With no excluded sentence this is the same first dated sentence as before.
- `POST /messages/send`: `report` absent → unchanged; boolean → passed to capture; any other type → 400 before the send.
- Reply hint: one added sentence; destination and type text unchanged.

## 1. Over-block

A real order can still be dropped only when its dated sentence neither addresses the receiver ("you", "your") nor says "please", and is phrased as the sender's own future ("We will ship it by noon" meant as "ship it") or names a source ("The Chief ruled the group lands by 17:30" sent to the group's owner). Mixed messages are safe: a status line ahead of a real ask ("I'll have part 2 by 17:00. Please screen part 1 by 18:00.") keeps the ask, because every dated sentence is judged. Commands that name a source but use "please" or "you" ("Please screen it by 18:00, as the Chief asked."; "Per the Chief, send your tree by 17:30.") stay orders; "per" and "ruling" are not attribution cues (they appear in commands and rates). The message itself is always delivered; only the reminder record is affected.

## 2. Under-block

Reports that state a time without a first-person promise or an attribution cue ("Part 1 to Turns by 16:45") are still filed, unless the sender marks `"report": true`. The reply hint now tells every replying session about the flag.

## 3. Level-of-abstraction fit

The classification sits beside the capture, in its own small module; the time detector (`detectPromisedTime`) and the order service are unchanged. The Chief's exclusion is untouched (Chief 58160d1d: "Do not change how the Chief's exclusion works").

## 4. Signal vs authority compliance

Capture records an unconfirmed order, which is a signal; this narrows when that signal is written. It blocks no message and grants nothing.

## 4b. Judgment-point check

Deterministic patterns on the one dated sentence the detector already returns; no LLM. Kept narrow so a miss costs one dismiss and a wrong exclusion costs only a reminder.

## 5. Interactions

- Order service, ledger, digest and overdue pass: unchanged; they see fewer false unconfirmed orders.
- Cross-machine capture: the same check runs before the pool lookup, so a filtered message never triggers the listing.
- `type: info` / other non-handoff types: still never captured, as before.

## 6. External surfaces

One optional request field (`report`), one sentence in the same-agent reply hint shown under every inter-session message, and one sentence in the existing awareness entry `src/data/awareness/orders-come-back.md`.

## 7. Multi-machine posture

Machine-local check at the sending machine, before any pool lookup.

## 8. Rollback cost

Revert. Senders still sending `report` are then ignored on that field (unknown body fields are not read), and capture returns to today's behaviour.

## Seen before

Searched: orderCaptureFromSend | orderRecorded | detectPromisedTime | status reports filed as orders | chiefOfStaffConversation exclusion | open PRs on order capture (src, tests, side-effects records, open and closed PRs, 2026-12-13)
Found: 2026-12-13, Compass message to Throughput quoting a Chief deadline recorded as an order and dismissed nine minutes later (Compass ledger row B14); 2026-12-13, Token Pacing's own hand-over messages to Turns answered with orderRecorded (memory lesson "A send that carries a time is filed as an unconfirmed order"); earlier, the capture's own comment: status reports to the Chief were a quarter of open orders, fixed by excluding the Chief as receiver only.
Differs: the earlier fix excluded one receiver; this one judges the sentence and lets the sender declare a report. No open PR touches order capture.

## Test and awareness inventory (Chief's standing rule)

- Carried: tests/integration/orders-routes.test.ts existing cases (a dated handoff is recorded; type info is not; routes, pass, digest) unchanged; tests/unit/message-formatter.test.ts unchanged (it checks contained text only).
- Added: tests/unit/order-capture-speech.test.ts (report flag; asks stay orders; own promise; first-person sentence that asks or addresses the receiver stays an order; quoted deadline; quoted ruling addressed to the receiver, "please" with a named source, and "per the ruling" commands stay orders); tests/integration/orders-routes.test.ts gains two cases (report, own promise and quoted deadline record nothing; a status line ahead of a real ask records the ask; a plain ask still records; a non-boolean report answers 400).
- Owed: none. Awareness: the reply hint, and one sentence added to src/data/awareness/orders-come-back.md.

## Conclusion

Small, deterministic, narrow; safe to screen in a group (no shared default or list edited).

## Second-pass review

Independent non-author read-only subagent, 13 Dec 17:20 PT: VERDICT CONCERN, fixed before hand-over. Finding: only the first dated sentence was judged, and the own-promise and attribution rules ignored "you", so mixed status-plus-ask handoffs ("I'll have X by 17:00. Please screen Y by 18:00.") and "I'll merge once you push by 18:00" lost real asks; "per" matched "per hour". Fixed: every dated sentence is judged and the first ask is recorded; second person or "please" is never excused; "per" and "ruling" removed; §1 rewritten; regression cases added. It confirmed the 400 fires before the send with no existing caller sending `report`, the Chief exclusion is untouched, the route tests use the real boot and fake-timer pattern, and no test pins the footer line exactly. It suggested one sentence in orders-come-back.md, now added.

Re-read of the fixed tree e5b392c0, Gemini Support (Echo), non-author, 13 Dec 2026 17:27 PT: CONCUR. "The first reader's concern is closed: orderCaptureFromSend now walks splitSentences(body) and records the first dated sentence that notAnOrder does not excuse, so a status line ahead of a real ask keeps the ask." Notes, not holds: both directions err toward recording; a relayed ask naming the receiver in the third person is excused as a quoted deadline, and the reminder then lives on the original issuer's own message.

## Evidence pointers

- Compass e2a2a672 / 13cb6f3a (B14), Chief 58160d1d (scope), Token Pacing sends answered with orderRecorded on 13 Dec 16:57.
