- **Harm:** A single request appeared as three cards after the agent withdrew and replaced its promises. The board made one task look like three jobs.
- **Smallest change:** Attach a repeated promise to the oldest eligible open card for the same verified request. Return its address and wait until all linked promises have ended before claiming completion.
- **Left out on purpose:** Existing duplicate cards stay separate. A follow-up change handles those cards. Each promise keeps its own record.

# Side-Effects Review — Group: keep repeated promises on one request card

**Version / slug:** `group-one-card-per-request`

**Change class:** correction — corrects: observed: A single request appeared as three cards after the agent withdrew and replaced its promises. The board made one task look like three jobs. — surface: work board

## Summary of the change

Attach a repeated promise to the oldest eligible open card for the same verified request. Return its address and wait until all linked promises have ended before claiming completion.

## Composition

The single member is upgrades/side-effects/one-card-per-request.md, with its plain record upgrades/side-effects/one-card-per-request.eli16.md and its release fragment upgrades/next/one-card-per-request.md.

## Decision-point inventory

- Linking changes references only. It grants no approval. Requests for outside actions and cards awaiting confirmation cannot take a repeat this way.
- Each computer can match only the records it has received. Two computers recording at the same time can still create separate cards. A missing promise delays completion until its record arrives.

## 1. Over-block

Two distinct pieces of work recorded against the same verified request may share a card. Each promise still has its own identity, evidence and completion state.

## 2. Under-block

If linking fails, the server warns and still returns the recorded promise. The usual recording path can try again. A full card or an unverified request can still produce a separate card.

## 3. Level-of-abstraction fit

Simplest sound route: Attach a repeated promise to the oldest eligible open card for the same verified request. Return its address and wait until all linked promises have ended before claiming completion.

## Framework generality

The server applies the same request checks across agent engines.

## 4. Signal and authority

Linking changes references only. It grants no approval. Requests for outside actions and cards awaiting confirmation cannot take a repeat this way. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Each computer can match only the records it has received. Two computers recording at the same time can still create separate cards. A missing promise delays completion until its record arrives.

## 6. External surfaces

The work board keeps the existing card address when a link succeeds. The recording response identifies that card immediately.

## 7. Multi-machine posture

Each computer can match only the records it has received. Two computers recording at the same time can still create separate cards. A missing promise delays completion until its record arrives.

## 8. Rollback cost

Revert the commit and retain the journal. Earlier readers can create separate cards again and may claim completion after the first delivery.

## Conclusion

Existing duplicate cards stay separate. A follow-up change handles those cards. Each promise keeps its own record. The original code failed all five planned checks across three files. The checks compare the returned card address with the stored card, count the promises attached to it and check when completion may be claimed.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing sweep revisits unfinished cards when the last withdrawal or missing record arrives. No new scheduled task is needed.

## Evidence pointers

tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/e2e/agent-work-cards-alive.test.ts. The original code failed all five planned checks across three files. The checks compare the returned card address with the stored card, count the promises attached to it and check when completion may be claimed.

## Seen before

A single request appeared as three cards after the agent withdrew and replaced its promises. The board made one task look like three jobs.

## Constitution check

The review on 29 December 2026 checked 113 standards and raised three points. Each is answered here.

1. The store enforces the limit of 20 references. WorkCardStore rejects a longer list and WorkBoardService refuses both creation and editing above that limit. Removing another reference would lose an existing link. The next promise therefore gets a separate card when the first is full.
2. The request matching rule in the order excludes outward actions. An existing approval must never cover a new outside action by association. The Jobs and Projects review also requires a separate card while the first awaits confirmation. Otherwise a person confirming the earlier work could close the later promise too.
3. Existing duplicates have a separate assigned repair, S2379, in the same work plan. The owner is Codex Builder One. The present change prevents new duplicates for eligible requests. It leaves existing card histories intact.

## Second-pass review

**Reviewer:** Jobs and Projects
**Verdict:** PASS on the code at 878ed6291002d5412cd1a03db39eda917fd8f70d, following the two corrections requested. The reviewer checked that a failed link leaves the recorded promise intact and the caller gets a successful response, and that a card awaiting confirmation cannot take a new promise. Test results are recorded separately.

The integration case in tests/integration/agent-work-cards-routes.test.ts checks the card address returned by POST /commitments and a successful response after a link failure. The running server case in tests/e2e/agent-work-cards-alive.test.ts checks the card stored for that address. The route adds one catch and one matching error type check. The folder tests and remaining source readers are listed for the joined run.

The three changed files passed all 47 cases on each of three runs. The receipts are mrow:onerequestonecard2TAG, scr-jonerequestonecard2TBG-931a21d8, scr-jonerequestonecard2TCG-b5bd7b25. The first attempt at the second run stopped for low memory before any test ran. The Mini ran it again in full.
