# Side-Effects Review — a reminder miss names the conversation where the question is open

**Version / slug:** `profile-question-reminder-conversation`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (see below)`

**Change class:** correction — corrects: observed: on 9 Dec 2026 a settings question still open was reported closed after a reminder looked in the wrong conversation — surface: topic-profile proposal reminders

## Summary of the change

The `remindRequestId` path of the topic-profile propose route looks a question up under `confirmIn ?? target topic`.

A cross-topic question is stored under the conversation it was asked in. So a reminder sent without `confirmIn` missed, and got `409 fresh-proposal-needed` ("no longer available"). On 9 Dec a session then told the owner the question had closed five minutes after it was asked, although its lifetime is 30 minutes.

The change has two parts:
- `ProfileProposalRequests.openSourceOf(id)` returns the source and target of an unconsumed, unexpired question.
- On a miss, the route answers `409 wrong-confirm-conversation` with the `confirmIn` to use only when four things hold:
  - the id is open for the same target under another conversation;
  - the question's stored placement still equals the live placement for that conversation and target;
  - for a different conversation, the cross-topic switch is live;
  - `crossTopicEligibilityFor(source, target)` still passes.

  Every other miss, including any failed read, still gets the generic `fresh-proposal-needed`, with no number, no send and no consumption.

## Decision-point inventory

- The reminder miss classification: **invariant**. It is an exact id lookup plus a target equality. The new answer grants nothing, sends nothing and writes nothing.

## 1. Over-block

None. The new answer replaces one 409 with a more precise 409.

## 2. Under-block

None. Consent is unchanged: a reminder still needs the right conversation, and a change still needs the owner's native reply.

## 3. Level-of-abstraction fit

The lookup lives in the store that owns the questions. The answer lives in the route that already answers misses.

## 4. Signal vs authority compliance

It is a signal to the caller. It holds no authority.

## 4b. Judgment-point check

None.

## 5. Interactions

- **Who can see it:** the authenticated agent, who already knows the id. The answer adds the asking conversation's number only while that conversation is still a valid place to confirm from (a hold from the design reviewer). A source that became confined, lost its verified operator, or had cross-topic confirmation switched off is never named.
- **Targets:** only a question for the same target is named.

## 6. External surfaces

- One new 409 reason, `wrong-confirm-conversation`, on the propose route.
- An awareness entry tells sessions that this reason is not "closed".

## 7. Multi-machine posture

Unchanged. Questions are in-memory per server, as before.

## 8. Rollback cost

Revert the commit.

## Conclusion

It turns a misleading "gone" into a precise "open there", with no consent change.

## Second-pass review (if required)

**Reviewer:** Identity and security levels session (non-author), 14 Dec: static read of the built code, CONCUR; a later one-assertion test fix found by the screen was read as a delta, CONCUR. The design was accepted by the Chief of Staff.
**Independent read: held, then its corrections applied:**
- eligibility, the switch and the placement are re-checked before any number is named;
- the generic miss is returned otherwise;
- the omitted-confirmIn case is tested after confinement and with a valid unchanged source;
- the wording no longer says the generic miss proves the question closed.

The corrected code goes back to Identity for its read before the commit goes final.

## Seen before

- Searched: the profile proposal reminder code and its records on main, and the write-up of the misreported request.
- Found: the same request was misreported as closed on 9 Dec, because the reminder looked for the open question only in the conversation it was asked from.
- Differs: the reminder now names the conversation where the question is still open, instead of reporting it closed.

## Evidence pointers

- `tests/unit/profile-proposal-requests.test.ts`: `openSourceOf` for open, unknown, answered and expired questions.
- `tests/integration/topic-profile-routes.test.ts`:
  - a reminder without `confirmIn` and with a valid, unchanged source gets `wrong-confirm-conversation` naming 130715, sends nothing and creates nothing;
  - after the source loses its verified operator, or cross-topic confirmation is switched off, the same reminder gets the generic miss, containing no number, with no send, and the question is kept;
  - an unknown id still gets `fresh-proposal-needed`.

## Class-Closure Declaration (display-only mirror)

The agent-authored defect (a session stating a 409 as "closed") is closed by the precise answer plus the awareness entry.
