# An order lookup tells the agent when to try again

## What Changed

The agent gets a reason to check again when it cannot find the current copy and the search shows that a computer was unreadable or that the order moved. The same advice appears on the receipt if this prevents a result letter from closing the order.

## What to Tell Your User

Your agent can tell when it should check an order again after a move. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, a closing attempt on a moved order reports it missing, a search with an unreadable computer and no transfer record returns no order, and a lookup with only a transfer record gives no retry advice. The route case also checks delivery and the receipt for a sent letter. The service case retries the same letter after the computer holding the order becomes readable. It checks that the order changes from open to delivered even while another computer remains unreadable. The route case checks that a sent letter has a successful receipt with orderNotClosed. The startup case checks that an unknown order still returns 404.
