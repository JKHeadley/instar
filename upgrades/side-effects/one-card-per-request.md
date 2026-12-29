# Keep repeated promises on one request card: side effects

**Change class:** correction — corrects: observed: A single request appeared as three cards after the agent withdrew and replaced its promises. The board made one task look like three jobs. — surface: work board

Tier 1. Runtime file: src/core/WorkBoardRequestGate.ts, src/core/WorkBoardService.ts, src/server/routes.ts. Test file: tests/unit/agent-work-cards-gate.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** A single request appeared as three cards after the agent withdrew and replaced its promises. The board made one task look like three jobs.
- **Smallest change.** Attach a repeated promise to the oldest eligible open card for the same verified request. Return its address and wait until all linked promises have ended before claiming completion.
- **Left out on purpose.** Existing duplicate cards stay separate. A follow-up change handles those cards. Each promise keeps its own record.
- **Over-block and under-block.** Two distinct pieces of work recorded against the same verified request may share a card. Each promise still has its own identity, evidence and completion state.
- **Failure.** If linking fails, the server warns and still returns the recorded promise. The usual recording path can try again. A full card or an unverified request can still produce a separate card.
- **Does the server wait?** The route checks the local board before replying. The existing sweep checks for late records within its work budget.
- **Layer and authority.** Linking changes references only. It grants no approval. Requests for outside actions and cards awaiting confirmation cannot take a repeat this way. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer can match only the records it has received. Two computers recording at the same time can still create separate cards. A missing promise delays completion until its record arrives.
- **External surfaces.** The work board keeps the existing card address when a link succeeds. The recording response identifies that card immediately.
- **Rollback.** Revert the commit and retain the journal. Earlier readers can create separate cards again and may claim completion after the first delivery.
- LIVE: After installation, compare the next replacement promise with its original card address and confirm that the board shows one open card.

## Seen before

A single request appeared as three cards after the agent withdrew and replaced its promises. The board made one task look like three jobs.

## Constitution check

The review on 29 December 2026 checked 113 standards and raised three points. Each is answered here.

1. The store enforces the limit of 20 references. WorkCardStore rejects a longer list and WorkBoardService refuses both creation and editing above that limit. Removing another reference would lose an existing link. The next promise therefore gets a separate card when the first is full.
2. The request matching rule in the order excludes outward actions. An existing approval must never cover a new outside action by association. The Jobs and Projects review also requires a separate card while the first awaits confirmation. Otherwise a person confirming the earlier work could close the later promise too.
3. Existing duplicates have a separate assigned repair, S2379, in the same work plan. The owner is Codex Builder One. The present change prevents new duplicates for eligible requests. It leaves existing card histories intact.

## Framework generality

The server applies the same request checks across agent engines.
