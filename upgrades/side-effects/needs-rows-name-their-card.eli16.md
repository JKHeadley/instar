# Each Row on the Needs-You List Says Which Card It Is About

**Change class:** correction — corrects: observed: with the owner-admission filter on, every Work Board approval on the Needs-you list read "Approve a card before the agent starts", so four different approvals looked the same — surface: approval and question rows on the console Needs-you list, its closed line and Home name the card or change they are about

## What this is

The Needs-you list shows what waits on the owner. Some rows ask for an approval before the agent starts a piece of work, and some ask a question about a project.

## What went wrong

The list has a filter that hides work the agent does itself. With that filter on, the server sends every approval with the same headline: "Approve a card before the agent starts". The name of the card travelled along with the row, but the page did not show it. On 21 December four different approvals stood on one list and looked exactly the same. The owner had to open each one to learn what it was.

## What changes

The page now puts the name in the headline: Approve "Send the monthly summary by email". A question reads: Answer a question about, followed by the name of its card. If a row has no name, it keeps the old headline. What an approval signs does not change. If a broken row ever named one card but would act on another, the page now leaves it out and says that some requests cannot be completed here.

## How to undo it

Revert the change. No setting and no stored data changes.

## Seen before

- **Searched:** the history of the fixed headlines in src/core/OwnerNeedsCardAdmission.ts and of the console strip
- **Found:** #4178 added the fixed headlines and the detail with the card's name, but only the sign-in row shows its detail
- **Differs:** this shows the name for approvals and questions too

## What to decide

No action is needed from the owner.
