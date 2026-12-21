# Needs-you rows name the card they are about

<!-- bump: patch -->

## What Changed

With the owner-admission filter on (`needsYou.ownerAdmission.enabled`), the server gives a Work Board approval, a card question and a code-owner approval one fixed title each. The console drew only that title, so several approvals looked the same. The name was already in the row's typed detail. The console now shows it after a fixed verb: Approve “card name”, Answer a question about “card name”. The same title is used in the open list, on the closed line and on Home.

The server, both list formats and what an approval signs are unchanged. A row without a usable name keeps its fixed title. A Work Board row whose name and action point at different cards is no longer drawn, also on a device that could sign it; the list then says that some requests cannot be completed there.

## What to Tell Your User

Each approval or question on the Needs-you list now says which card it is about.

## Summary of New Capabilities

None.

## Evidence

Seen on a live list on 21 December, minutes after the filter was switched on: four different approvals all read "Approve a card before the agent starts". New unit tests draw two approvals and check that each row names, opens and signs its own card.
