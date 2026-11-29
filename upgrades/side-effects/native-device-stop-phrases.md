# Side-Effects Review — the phone's status answer carries the exact stop set

**Version / slug:** `native-device-stop-phrases`
**Date:** `2026-11-27`
**Author:** `Echo (Instar Android App session, topic 150327)`
**Second-pass reviewer:** `independent fresh reviewer subagent, 2026-11-28 14:59 PT: CONCUR (not required for Tier 1; run per the Studio-turns rule)`

## Summary of the change

`GET /mobile/device` (device-signed, the phone's own status) now adds `stopPhrases: exactStopPhrases()` when the device is `active`. It is the same snapshot the browser status already serves (`browserOutboxSupport` in `mobileBrowserDevices.ts`) and the same set `isExactStopMessage` admits stops by. The Android app needs it to keep the durable-outbox rule "a saved exact emergency stop is held for a new explicit Send, recognized only from the server's advertised canonical set" (docs/specs/web-chat-durable-outbox.md), tracked as commitment CMT-2372.

Tier 1: one route, two lines of source, one integration assertion pair. A revert removes the field and nothing else.

## Decision-point inventory

None added or changed on the server. The field is information; the phone decides what to hold.

## 1. Over-block

None on the server. On the phone, an agent without this field makes every saved text "unknown", which the phone holds for a tap. That is the spec's chosen direction and is the phone's concern.

## 2. Under-block

The field is a snapshot at read time. If the set changes between the phone's read and a later send, the phone re-reads before every recovered send, and a match at either time holds.

## 3. Level-of-abstraction fit

The phone's status answer is the one device-signed read every phone already makes, and it is where the browser equivalent lives (its status answer). No new route.

## 4. Signal vs authority compliance

Signal only. The server keeps its own stop admission at receipt; the list grants nothing.

## 4b. Judgment-point check

No judgment. Exact set membership.

## 5. Interactions

- Pending, declined, expired and revoked phones get no list (pending is asserted; the others are covered by the active-only check), so a not-yet-approved phone learns nothing new.
- Browser devices also call this route; they gain the same list they already get from their own status answer.
- iPhone app: an extra unknown field in its status JSON (not verified from this repo; the iPhone code lives elsewhere).

## 6. External surfaces

One new response field on `GET /mobile/device` for active devices. The stop words are not secret (they are the words a person types).

## 7. Multi-machine posture

Machine-local and identical everywhere: `exactStopPhrases()` is a constant set compiled into the build. Two machines on different versions could answer different sets; the phone holds on a match from either read.

## 8. Rollback cost

Revert the commit. Phones then see no list and hold saved texts for a tap (safe direction). No state, no migration.


## Second-pass review

Reviewer: independent fresh reviewer subagent (2026-11-28 14:59 PT). Verdict: CONCUR. Findings: two wording corrections in this artifact (applied above); the phone must lowercase and trim before comparing, matching isExactStopMessage (phone-side, already done in protocol/ExactStop.kt).
