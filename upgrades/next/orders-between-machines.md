<!-- bump: patch -->
# A machine reads the orders of another one to the end

## What Changed

A machine now reads the list of orders of another machine to its end. Before, it took the first 2,000 and did not say that more were left out. If a list cannot be read to its end, that machine is named as not fully read.

## What to Tell Your User

If you use your agent on several computers and it keeps many orders between its sessions: late orders are now found in the whole list of the other computer, not only in its first 2,000.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on our own leading machine on 25 December 2026, 22:43 Pacific: the answer to other machines held more than 2,000 orders in 3.5 MB; the asking code took 2,000. On that evening no confirmed order was open on it, so no late one was missed yet.
