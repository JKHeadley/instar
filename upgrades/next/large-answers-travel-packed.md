# Large JSON answers travel packed

## What Changed

The machines of one agent send each other far less data for the same answers.

## What to Tell Your User

If one of your computers is on a slow or metered line, your agent now uses much less of it. You do not have to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: how much two machines send each other in an hour, measured with the same tool before and after, and how many questions they asked in that hour. One case in the started server fails without the change and passes with it: the same large answer travels packed for an asker that accepts it, and plain for one that does not. The other cases run the new step over a real connection: who gets a packed answer, what stays plain, a signed answer that is checked on the other side, a packing that fails, throws or never ends, the server's own time limit running out while an answer is packed, late calls, and an asker that hangs up. Two servers, one with and one without this change, asked each other in both directions on Node 22 and 24: the asker read the same content, and 46 KB travelled as 16 KB.
