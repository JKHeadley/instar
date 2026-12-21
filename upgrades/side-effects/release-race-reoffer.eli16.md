# A release commit landing just before the hand-off no longer throws away a pass

## What happened

When a change passes its full test run, the verifier hands it to the landing step. Just before landing, it reads main one last time. If main has moved, the pass is set aside and the change is tested again from scratch, which takes about 20 minutes on a test machine.

After almost every landing, a small automatic commit follows a few seconds later: the release commit, which only changes the version number and the lock file. The verifier already knows how to recognise those, and it lets a pass land on top of one. But it only asked that question earlier in the hand-off. On 20 and 21 December, a release commit arrived in the few seconds between that question and the last read of main. Both times a good pass was thrown away and a whole run was repeated while ten other changes waited behind it.

## What changes

When the last read finds main moved, the verifier now offers the pass once more before asking for a new run. That second offer goes through exactly the same checks as the first: it reads main again, proves that only release commits were added, and checks that main is healthy. If that is true, the change lands. If main moved because of a real change, if the proof fails, or if main moves yet again, the change is tested again in full, exactly as before.

## What does not change

No pass lands on weaker evidence than before. Real changes on main still force a new run. A hand-off that may already have done something is never offered twice.

## Who sees it

Nobody directly. Fewer changes wait 20 extra minutes after a release commit lands at the wrong moment.
