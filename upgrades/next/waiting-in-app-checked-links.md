# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The advisory outbound rule B26 (`B26_WAITING_ASK_UNLINKED`, switch `toneGate.waitingAskLinks.enabled`) now covers two kinds of message. The first refers back to an earlier ask. The second points the person to something waiting for them somewhere else: the app, a Work Board card, Needs you, or an approval page. Either kind must carry the link to that exact item (docs/specs/waiting-in-app-checked-links.md).

For each Work Board card the message links, the review now gets a fact saying who that card is waiting on: `owner`, `someone-else` or `nobody`. The fact comes from the new read-only `WorkBoardService.ownerWaitingState`, which uses the same lane the owner's board shows. Two cases are handed back to the agent:
- a card described as waiting on the person when it is done, archived, removed or back with the agent;
- a card that this machine's console cannot show, which reads as "not available at this link".

Card facts are read from memory before the log lookup, within the existing evidence budget. Card links past the budget are counted as not looked up.

The project-app index is now warmed on every machine after each project-app or work-card commit, and after a review that found it cold. While it is cold, a card's waiting state reads UNCONFIRMED.

Decision rows that carried card facts gain `waitingAskCardCounts`. The prompt id gains the suffix `-b26v2`. No config key changes.

## What to Tell Your User

When I tell you something is waiting for you in the app or on a card, the message now carries a link to that exact item. Before saying so, I check that the card really is still waiting on you.

## Summary of New Capabilities

- B26 now covers pointers to items waiting elsewhere, and checks whether a linked card is really still waiting.
- `WorkBoardService.ownerWaitingState(view)` says who a card waits on, matching the owner's board.

## Evidence

Tests:
- `tests/unit/messaging-tone-gate-b26.test.ts`: rule text, the card-row serialiser, the counts, the render order and the decision-row field.
- `tests/unit/work-board-owner-waiting-state.test.ts`: the mapping against the real service, the owner count unchanged, readiness, and the start-decision guard.
- `tests/unit/ProjectAppCustomSource.test.ts`: index readiness and the coalesced warm-up.
- `tests/integration/telegram-reply-b26-waiting-ask.test.ts`: card facts through POST /telegram/reply. It covers a done card and a waiting card; a card not available here, with and without another machine; a removed card's title kept hidden; a cold index warmed only after the verdict; and a full budget.

On the M5 at d656361e: tsc exit 0, unit 72/72, integration 18/18.
