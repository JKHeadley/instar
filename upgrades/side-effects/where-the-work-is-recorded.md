# A work card can show where the work went: side effects

**Change class:** capability — ladder: not applicable: An explicit request records where one card belongs. There is no new autonomous decision or default behavior to graduate.

Tier 1. Runtime file: dashboard/console/work.js, src/commands/server.ts, src/core/WorkBoardService.ts, src/core/WorkCardStore.ts, src/core/types.ts, src/core/workBoardViews.ts, src/data/awareness/agent-withdraw-own-card.md, src/server/routes.ts, src/server/workBoardRoutes.ts. Test file: tests/e2e/agent-work-cards-alive.test.ts, tests/integration/work-board-routes.test.ts, tests/unit/work-card-agent-withdraw.test.ts.

- **Harm removed.** An agent could leave a started card on the open board after its work moved into a plan. Someone could take the same task a second time.
- **Smallest change.** The existing archive request accepts a destination alongside the reason. An eligible internal card leaves the open board and keeps its history.
- **Left out on purpose.** No automatic cleanup of old cards, new approval, completion, message or pickup. A written plan or proof cannot be verified by the board.
- **Over-block and under-block.** A computer that has not reported support can delay filing. A free text reference may be wrong even if it passes validation.
- **Failure.** A refusal before the write leaves the card in place. If the response is lost, read the card before trying again.
- **Does the server wait?** No remote request is needed during the write. A missing capability report requires a later attempt.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every other computer in the group must run a compatible release and report both reader capabilities before the agent can put away work with a destination. This includes a sleeping laptop. A version number alone cannot establish support for destinations.
- **External surfaces.** The opened web card, the board projection, the journal and the existing archive request change together.
- **Rollback.** Stop new filings with destinations. Retain a compatible reader for existing records. Older readers may put cards back on the board. Check replay and the evidence before resuming.
- LIVE: To be looked at after the installation: confirm all computers have reported support before using a destination. On an invented card check the reason, destination, retained evidence and restore.

## Seen before

- Open the archived card to see why the agent put it away and where to find the work. A card destination is a link. A plan or proof appears as text.

## Constitution check

One completed run on January 1, 2027 at 02:06 Pacific checked 113 standards and raised four questions.

1. Maturation Path. The new field records where one explicitly selected card belongs. It adds no autonomous decision, default cleanup, timer or rollout switch. Reader compatibility governs when the field may be written. The first use should be a single reversible filing with evidence checked after replay.
2. Judgment Within Floors. The board already protects any personal edit. Leaving out assignments and links because the board stores them separately allowed an agent to put away work someone had just assigned. The new cases cover this specific loss of control. No text interpretation can establish that the person meant to give up that control. A person can still close the card directly.
3. Computer compatibility. Both flags have a role for every destination. An older reader can reject the archive of a started card and return it to the open list, creating a second opportunity to take the same work. Both a written plan and a card reference use that same archive record. The ordinary path still asks only for ordinary support.
4. Team access. The card projection exposes the destination, its link and the expanded summary only to the agent or owner. Other readers do not get a destination in the withdrawal history. Opening a referenced card uses the usual card read with its own access check. The reason remains visible to readers of the source card, so it must be appropriate for them.

## Framework generality

The board uses the same card records and rules for each agent framework.
