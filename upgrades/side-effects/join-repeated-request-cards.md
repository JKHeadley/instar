# Show one card for repeated copies of the same request: side effects

**Change class:** correction — corrects: observed: Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented. — surface: work board

Tier 1. Runtime file: src/core/WorkBoardService.ts, src/core/WorkBoardRequestGate.ts, src/core/workBoardViews.ts and src/core/workSourceCards.ts. Test file: tests/unit/agent-work-cards-store.test.ts, tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts and tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.
- **Smallest change.** The regular board sweep adds missing promise references to the oldest open card for the same verified request. Once it has all the references, the board leaves the untouched copy out of lists.
- **Left out on purpose.** Different requests, outward work and cards with separate activity stay visible. If the older card is closed, waiting for confirmation or full, it cannot take missing references. The younger card remains visible until every reference is covered.
- **Over-block and under-block.** An automatic project assignment or a system note alone does not establish separate work. A personal edit, a question, evidence, a hold, a claim or a pickup keeps the copy separate.
- **Failure.** An incomplete link leaves the card visible. Finishing or archiving the older card does not undo a completed link. Records and histories stay separate.
- **Does the server wait?** The existing sweep uses its current write budget. Reads use the local card records and do not contact another service.
- **Layer and authority.** No approval moves between cards. A person acting on a card protects it. Only the owner and agent see the related card addresses. The change grants no new access to conversations. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer derives the same result from the same records, using creation time and then card identifier. A computer missing a reference can temporarily show both cards. It catches up through ordinary replication.
- **External surfaces.** The board and the list above the conversation omit joined copies. The owner and agent can follow the older card from a direct link to the copy.
- **Rollback.** Reverting restores the previous lists. Promise references already added stay on the older card. The old reader can choose either card for a shared reference.
- LIVE: After installation, compare the Work page and the list above the conversation at desktop and phone widths. Check the original links and confirm that different requests stay separate.

## Seen before

Replacing a promise could leave multiple open cards for one request. People saw the same work several times even after new duplicates had been prevented.

## Constitution check

On 29 December 2026 at 09:42 Pacific, one completed run checked 113 standards and raised one question about the reference limit.

The store rejects any record with more than twenty references. Both the repair and the ordinary writer use that same limit. When there is no space for a reference, the younger card remains visible. No promise is dropped to make room.

## Framework generality

The board uses the same stored facts for every agent engine.
