<!-- bump: patch -->
## What Changed
The owner can let waiting agent-only Work Board cards start with one card and one Face ID tap. The server builds the card from the live board. It names how many cards start, how many stay paused, and what Approve does. The tap approves exactly the cards shown, with the content shown, and later agent-only cards the server marks as made after it. Outward cards still ask one by one. The card is sent only to the Instar app, and only once a device has turned on approvals. If a listed card changes before the tap, the tap normally uses up nothing and a card with the current list is sent, at most three times in one window. If the change is caught only at the last check, the approval is recorded as not applied and no fresh card is sent yet. An approval that cannot be saved in time is cancelled wherever its cancellation reaches; cards another machine already started from it keep running. Saving the strict setting on the Work page takes the approval back.

## What to Tell Your User
"Your waiting agent-only cards can now start with one approval card in the Instar app: it says exactly which cards start and what Approve does, and one Face ID tap starts them. Anything that would send something outside still asks you each time, and the strict setting on the Work page takes the approval back."

## Summary of New Capabilities
`POST /trust/board-policy-bound` builds and sends the bound approval card from the live board (`{"dryRun":true}` previews it without sending). An optional `ownerQuote` names the owner's own Telegram message by topic and message id; the server reads the words itself.

## Evidence
Focused tests: unit (fold rule, port over a real Work Board service, approval side), integration (the route over HTTP with the real trust runtime and board, including the server-read quote), and lifecycle (a started server previews from the live board, holds the send floor, and refuses unauthenticated calls). Run on the Mac Mini; results for the committed tree are in the pull request. Independent second-pass reviews found no path that starts a card without the owner's exact approval; their other findings are fixed or tracked (CMT-2661, CMT-2662).
