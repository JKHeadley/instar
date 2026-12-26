# A running neighbour missing from the list is asked again before a send is refused

## What Changed

A message to an agent on the same computer is no longer refused only because that agent had dropped out of the list of known agents. Your agent asks it once more and then delivers.

## What to Tell Your User

Nothing to do. If the other agent does not answer either, the message is refused as before, up to five seconds later.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The real send route of both versions with a made-up neighbour and a made-up home on 25 December 2026. Before: refused in all cases. After: the message arrives once; two sends at the same time both arrive after one fresh question; a silent neighbour is refused after 5 seconds with the same words. Two agents of one name, a stopped one, an unknown name, a name with a prefix, a fingerprint, an error answer and a connected relay give the same answer in both versions. Fifteen new cases. Ten fail without the change: seven for the question itself (the row is unverified, other rows stay, two agents of one name, a registry that changes meanwhile, no usable answer, one shared question, an answer that never ends, when nothing is asked), two for the send route, and one end to end with two real agent servers. Five pass before and after: silent twice, two agents of one name, other answers, a prefix or a fingerprint, and a connected relay. Five older test files that send to a made-up name with no relay now use an empty registry of their own, so that they can never reach a real agent of that name; what they check is unchanged.
