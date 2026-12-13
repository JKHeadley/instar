<!-- bump: patch -->
## What Changed
Your agent can now take back a card it put on your Needs You list when the work is done or no longer needed, as long as no person has acted on that card. The card leaves your list, its record and history stay, and the reason is kept with it. The agent can put a withdrawn card back with one call. A daily count of these withdrawals is shown with the Work Board.

## Why
Finished cards stayed on your list because only a person could archive a card. A card your agent can clear itself should never wait on you.

## What Stays the Same
A card that a person opened, approved, declined, closed, archived, edited or answered can never be withdrawn by an agent, and any later action by a person overrides an agent's withdrawal. Agent withdrawals stay off until every one of your machines runs this version and has reported in during the last 15 minutes.

## What to Tell Your User
Finished cards your agent opened will now clear from your Needs You list by themselves, with the reason kept in the card's history. Anything you have acted on stays exactly as you left it.

## Summary of New Capabilities
An agent can withdraw, and restore, a Work Board card it opened that no person has acted on; withdrawals per day show on the Work Board.

## Evidence
Unit test tests/unit/work-card-agent-withdraw.test.ts: the reader accepts an agent archive only with a reason, and rejects every other agent tap and any agent unarchive of a person's archive; on records copied from another machine, an agent archive after a person's approve is rejected, a person's action after an agent archive wins, and it is never shown as a person's archive; person-created, inward, server-owned and phone-only cards are refused; a person's tap that lands during the write is caught and nothing is written; the gate refuses while any other machine lacks the reader advert or its report is stale or unknown; restore brings a card back unchanged; the daily count covers 14 days.
