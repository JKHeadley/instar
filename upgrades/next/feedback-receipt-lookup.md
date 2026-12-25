<!-- bump: patch -->
## What Changed

One feedback report can be looked up by its number: `GET /feedback/:id`, and the button "Look up a report" in the dashboard under Work, Development, Feedback. The answer keeps three things apart: whether the report is in this machine's own list, whether it was delivered, and whether a fix is confirmed.

## What to Tell Your User

You can type the number from a report's receipt and see what became of it, without going through the whole list. It tells you plainly when no fix is confirmed.

## Summary of New Capabilities

- `GET /feedback/:id` answers with one receipt. It reads only.
- "Look up a report" in the dashboard's Feedback section.

## Evidence

Report fb-135e3043-add is no longer in the list of the machine that was checked, which keeps 1,000 reports, although the received reports on the same machine still hold it. Until now nothing answered for its number.
