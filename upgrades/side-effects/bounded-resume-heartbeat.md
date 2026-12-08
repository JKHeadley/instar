# Side-effects review: bounded resume heartbeat

The timer observes a transcript before refreshing an existing resume binding. A positive observation may refresh only a current binding under the existing profile gate. An unknown or expired observation preserves the entry. Concurrent authoritative writes win. A failure in the recorder does not change the operation's result or grant authority to restart a session.

A stalled native operation keeps its slot until it settles. The deadline allows other server work to proceed. Fair scheduling gives healthy lookups a chance to run while one slot is blocked. With all outstanding slots blocked, the heartbeat defers further lookups and existing mappings remain available. The host registry retains its existing lock and write semantics.

The diagnostic extends the existing machine-local slow-call journal with per-call timing for the named synchronous filesystem checks. The journal contains the callback and path category plus allowlisted tail segments. It never stores the full path or file contents. Retention and permissions retain their existing bounds. Capture readers accept old rows and retain only allowlisted new fields. Slow-check evidence is informational and carries no authority to block or restart anything.

Rule for future timer changes: avoid synchronous filesystem calls from repeating timers on paths outside the agent's own home.

Rollback is a code revert through the normal deployment process. Resume map and journal formats do not require migration. Older readers can ignore the added diagnostic fields.
