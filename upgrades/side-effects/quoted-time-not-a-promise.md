# Side-Effects Review — a time inside quotation marks is not a promise or a due time

**Version / slug:** `quoted-time-not-a-promise`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: quoted example times read as promises and due times — surface: the promised-update watcher and order capture (shared detector)

## Summary of the change

Chief c2611242: the park on the due-time item is lifted for the quoted-time skip only. Named harm: at 05:18 PT on 11 Dec, a quoted "I will send it by 05:00" in a status message in topic 154539 raised a false "promised update late" notice in a topic a person reads.

`src/monitoring/promisedUpdateDetector.ts` adds `withoutQuotedSpans(sentence)`. It blanks closed straight-double-quoted and curly “ ” spans on one line, keeping the length. `detectPromisedUpdate` (the watcher, via PromisedUpdateCapture) and `detectPromisedTime` (order capture) resolve times on the blanked sentence. It adds no word lists and no other logic.

## Decision-point inventory

- Whether a clock or relative time in a sentence counts: unchanged, except that quoted spans are ignored.

## 1. Over-block

A real promise or order whose time is itself inside double quotes is no longer read, for example: I said "by 05:00" and I mean it. That is rare, and a quotation is not the usual way to state one's own deadline.

## 2. Under-block

Single-quoted examples are still read, because apostrophes would pair falsely. A quote that splitSentences cuts across a sentence end does not close, so it blanks nothing and is read as before. An unquoted worked example, like the Chief's 05:00 in 2d775f04, is still read; that is the still-parked first-time item.

## 3. Level of abstraction

The one shared reader of times, so both detectors change together.

## 4. Signal vs authority

Narrows when a signal (a promise or an order) is created; no blocking authority.

## 5. Interactions

None beyond the two detectors. The own-promise car stays parked.

## 6. External surfaces

Fewer false "update late" notices in conversations, and fewer false order rows.

## 7. Multi-machine posture

Machine-local by design: detection runs where the message is sent, unchanged.

## 8. Rollback cost

One revert.

## Second-pass review

**Reviewer:** non-author reviewer subagent, read only, CONCUR 05:22 PT Fri 11 Dec 2026. A span blanks only when it closes on the same line, so a real promise is lost only to a stray odd quote such as an inch mark (rare, and milder than the false late notice). A quote that splitSentences cuts leaves an unpaired mark, so nothing is blanked and the old behaviour holds. The replace keeps length and cannot throw. Both alternatives are linear negated character classes. The test instants are correct (PST, UTC-8). No existing detector or capture test changes. Nothing was run.

Tests a screen should run: tests/unit/promised-time-quoted-span.test.ts, tests/unit/promised-update-detector.test.ts, tests/unit/promised-update-capture.test.ts, tests/unit/detect-time-promise-hedge.test.ts, tests/unit/promise*.test.ts, tests/unit/PromiseBeacon*.test.ts, tests/unit/order*.test.ts, tests/unit/orders*.test.ts.
