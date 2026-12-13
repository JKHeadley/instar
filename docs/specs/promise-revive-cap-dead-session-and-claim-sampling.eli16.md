# Promise follow-through and claim-check sampling (plain-language overview)

When an agent promises to do something ("I'll report back by 3"), Instar tracks the promise. If the session that made the promise dies, an optional feature called escalation can start a fresh session for that conversation, so the promise is not silently dropped. This change fixes two problems in that feature, plus one small problem in a separate check.

First, a dead session could hide. Escalation asked "is a session attached to this conversation?", but not "is that session alive?". A session that had crashed but was still attached looked present, so its promise was never followed up. Now only a live session counts, and a dead attached session is treated as gone.

Second, there was no daily limit on revivals. If many sessions died at once, for example after a machine restart, escalation could start many new sessions in a burst, each writing into its conversation. Now at most six real revivals happen in any 24 hours, across all promises. The count is kept in a small file so a restart does not reset it. If that file cannot be read, the limit is treated as reached, never as clear. A held revival is logged and tried again later.

Third, the completion-claim check (which checks whether a reply claims work the session did not do) only looks at a sample of replies while it is in observe-only mode, to save model calls. It stopped sampling as soon as its practice switch was turned off, although it still cannot act until its own accuracy bar is met. Now it keeps sampling until it can actually act.

These were built on 8 December in a batch that never reached the main code. Part of that batch is no longer needed, because later work already records each promise's session when the promise is made; that part is left out. Undoing this is a single revert.
