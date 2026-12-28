# The Work board shows how handed-over work was delivered against its first date

## What Changed

The Work board has a new closed line, “Handed-over work”, among the internal cards of the agent. It compares recorded deliveries of the last seven days with the first date they were given.

## What to Tell Your User

Nothing to do. On the Work board choose the internal cards of the agent and open “Handed-over work”.

## Summary of New Capabilities

`GET /follow-through/summary` also returns `handedOverWork`: for how many handed-over orders of the last seven days a delivery was recorded, and how early or late it came against the first date. The Work board shows it as “Handed-over work”.

## Evidence

Nothing was measured for this record. The page itself measures from the stored orders. Six cases. Three check the calculation with made-up orders: one delivery out of four, moved dates and the edges of the seven days, and unusable dates. One checks over the server that a moved order is compared with its first date. One draws the page and checks that nothing is read before the line is opened, and that a missing machine is named first. One starts the server and checks that the summary needs a sign-in.
