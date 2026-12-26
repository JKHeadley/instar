# The small model may decide that a finished run may end

When a session of an unattended run stops, your agent checks whether it stopped too early. A big model reads the last words and decides. Most stops are fine, and asking a big model about each of them costs a lot for little.

A small model has been answering the same question beside the big one. The threshold is 0.98 in both orders instead of 0.99 because the stricter value settled fewer stops (17 instead of 23 percent) and avoided no error: an independent judge found 38 of 40 right at 0.98 and 28 of 30 at 0.99, with the same two small errors in both and no important one. The rule for judging was fixed before the draw. The sample holds hardly any stop that really came too early, so one in 20 of Jev’s decisions still goes to the usual reviewer as well.

Jev is the name of the small model. With the setting on it is asked first, but only for named unattended runs, where every stop is judged and where the session already has its answer. Whether a run goes on is decided before that, by its own end test, and stays as it is. This check looks at the stop afterwards, for the record and for the notice that work was left. The small model may only say that the stop was fine. If it is not sure, if it thinks the run could go on, or if it fails, the big model decides as before.

The record of stops shows which of the two decided. The setting is read at every stop, so switching it back works at once.

To undo the change, revert it.
