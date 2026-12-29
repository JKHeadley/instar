- **Harm:** Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.
- **Smallest change:** The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.
- **Left out on purpose:** Different requests, outward work and cards with separate activity stay visible. If the older card is closed, waiting for confirmation or full, it cannot take missing references. The younger card remains visible until every reference is covered.

# Side-Effects Review — Group: show one card for repeated copies of the same request

**Version / slug:** `group-join-repeated-request-cards`

**Change class:** correction — corrects: observed: Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented. — surface: work board

## Summary of the change

The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.

## Composition

The single member is upgrades/side-effects/join-repeated-request-cards.md, with its plain record upgrades/side-effects/join-repeated-request-cards.eli16.md and its release fragment upgrades/next/join-repeated-request-cards.md.

## Decision-point inventory

- No approval moves between cards. A person acting on a card protects it. Only the owner and agent see the related card addresses. The change grants no new access to conversations.
- Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.

## 1. Over-block

An automatic project assignment or a system note alone does not establish separate work. A personal edit, a question, evidence, a hold, a claim or a pickup keeps the copy separate.

## 2. Under-block

An incomplete link leaves the card visible. Finishing or archiving the older card does not undo a completed link. Records and histories stay separate.

## 3. Level-of-abstraction fit

Simplest sound route: The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.

## Framework generality

The board uses the same stored facts for every agent engine.

## 4. Signal and authority

No approval moves between cards. A person acting on a card protects it. Only the owner and agent see the related card addresses. The change grants no new access to conversations. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.

## 6. External surfaces

The board and the list above the conversation omit joined copies. The owner and agent can follow the older card from a direct link to the copy.

## 7. Multi-machine posture

Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.

## 8. Rollback cost

Reverting restores the previous lists. Promise references already added stay on the older card. The old reader can choose either card for a shared reference.

## Conclusion

Different requests, outward work and cards with separate activity stay visible. If the older card is closed, waiting for confirmation or full, it cannot take missing references. The younger card remains visible until every reference is covered. Compare the open board, the cards above the conversation and the original links. The tests exercise three copies, a second reader receiving records in reverse order and a server restart.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing sweep revisits missing references. No new job, timer or message is needed.

## Evidence pointers

tests/unit/agent-work-cards-store.test.ts, tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts and tests/e2e/agent-work-cards-alive.test.ts. Compare the open board, the cards above the conversation and the original links. The tests exercise three copies, a second reader receiving records in reverse order and a server restart.

## Seen before

Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.

## Constitution check

On 29 December 2026 at 09:42 Pacific, one completed run checked 113 standards and raised one question about the reference limit.

The store rejects any record with more than twenty references. Both the repair and the ordinary writer use that same limit. When there is no space for a reference, the younger card remains visible. No promise is dropped to make room.

## Second-pass review

**Reviewer:** Jobs and Projects

**Verdict:** CODE PASS on revision 3, subject to the type check and tests.

The reader identified two gaps in the first revision. An automatic note or a project assignment could keep a duplicate visible. A member opening a direct link could also receive an archive marker. The reader checked the revised rule and the new examples. A person setting the project keeps that card separate. A system note and an automatic filing alone do not. A member gets neither a link to another card nor a marker suggesting someone archived this one.

The reader independently checked which cards would qualify. The check found the intended duplicates and left distinct requests from one message separate. It did not exercise the installed page. That check follows installation.

The author checked the readers of the card list. The board and the source conversation list omit joined copies. The project graph excludes the archived status. The pickup controller can still check conversation ownership, but receives no pickup for a joined card. The runtime sees no pending work, no releasable hold and no quiet retry on that copy. Its history, creation records, replication checks and conversation setup still cover every card. The approval statistics count actual decisions. A policy change cannot start a joined card. The startup log and capability inventory still count stored records, including joined copies.

The reviewer confirmed that the only further change gives each example in the counting test its own message and promise. The expected counts and the production logic are unchanged.
