# The test of a repeated signed reply no longer depends on speed

Agents on one computer send each other signed letters. Sometimes the same letter arrives twice, because the sender was not sure that the first one came through.

While the first copy is still being handed over, the second one is refused. Once the first copy has been handed over, a second one is let in again and marked as a resent copy. That is meant: a letter that is lost is worse than a marked copy.

A test sent the same letter twice and counted one delivery. That was right only while the first copy was still on its way. On 30 December 2026 the first copy was done sooner, the second one was let in, and the test reported a fault that was not there. The whole run needed a second try. After such a run the next restart has to check the whole main version again, which takes more than half an hour.

Now the test holds the first copy until the second one has its answer, so the order is always the same. A new case names the other half as well: a copy that comes later arrives, and it carries the mark.

The product does not change. No case is dropped, and none is less strict.