# Openings of the old dashboard are counted on every machine

## What Changed

The openings of the old dashboard are now added up over all machines of an agent. The machines ask each other for these counts in the signed way, and never with a token. If one machine cannot answer, there is no sum, and that machine is named.

## What to Tell Your User

Nothing changes on your pages. Your agent can now see over all its machines how often the old dashboard is still opened, and so decide when that page is no longer needed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation on all machines: whether the sum appears and no machine is named as missing. The cases let two machines with different tokens ask each other through the real routes. The sum is right, also when the address of the other machine may not get a token. A machine that does not know the question, or an asking machine without the signed way, gives no sum, names the missing machine, and no request with a token arrives there. Seven other forms of the question are refused.
