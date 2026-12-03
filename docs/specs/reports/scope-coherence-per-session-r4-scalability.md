# Round 4: scalability review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (2 DESIGN, 3 PRECISION)

Source read: `src/core/PostUpdateMigrator.ts` (collector and checkpoint templates around line 26082; the session-start reset around line 21958), `src/server/routes.ts:11932-11977`, `src/core/ScopeCoherenceTracker.ts`, `src/core/StateManager.ts` (read-only guard), and `src/commands/init.ts:5632` (the collector is registered on the Edit, Write, Bash, Read and Skill matchers with a 5 s timeout, so it runs on nearly every tool call).

## Findings

1. **DESIGN: the unscoped `GET /scope-coherence` replays every log synchronously on the server's event loop (§5).** The summary needs `implementationDepth` for up to 200 sessions. Under §4 that means reading and parsing up to 200 logs. A typical case is tens of MB. The worst case the spec allows is 200 × about 4 MB, roughly 800 MB. The tracker today is synchronous, using `StateManager` and `appendFileSync`, so an operator poll would stall every other route while it runs. **Fix:** build the summary from a bounded read. Options: cache each log's replay keyed by (mtime, size); read only the tail after the last `start`, `reset` or `grounding` event; or use async reads with a byte budget, and report `truncated` when the budget runs out. Add a test against 200 maximum-size logs.

2. **DESIGN: the claim that the log count "never passes 200" is false as written (§4).** `fs.appendFileSync` uses flag `a` by default, which includes O_CREAT. If a log is evicted or pruned while its session is still appending, the next append quietly recreates the log outside the creation lock, with no `start` event. The way a hook decides it is "creating" a log (an existence check, then the lock) is also a check-then-act race. Two parallel first tool calls can both take the create path, and the second evicts one more log than needed. **Fix:** open with `O_WRONLY|O_APPEND` and no O_CREAT. On ENOENT, take the creation path, and check under the lock whether the log already exists before evicting anything.

3. **PRECISION: the spec doesn't say how each PostToolUse checks the line caps (§4).** To enforce 2,000 and 4,000 lines, the collector has to count lines on every tool call. That's a full read of up to 4 MB, on top of any replay. Counting by bytes with one `fstat` (for example, 200 KB and 400 KB) is cheaper and gives the same bound. Also, concurrent appenders can each see 3,999 lines and all append, so the cap can be overshot by the number of writers at that moment. Say "about 4,000", not "never exceeds".

4. **PRECISION: the hourly sweep has no stated marker (§4).** "At most once an hour per session" needs state that the spec doesn't name. A single `scope-coherence--sweep.stamp`, checked with one `stat` before taking the lock, makes the sweep once an hour per machine, not once per session. Up to 200 sessions each taking the lock hourly is needless contention.

5. **PRECISION: failed appends are invisible to operators (§4).** A failed append writes only to stderr. Its direction is safe (it can only undercount), but a filesystem that stays unwritable would leave the feature silently dead. A cheap signal would help: an `appendFailedSince` stamp, folded into the retention counters on the next creation, which already holds the lock.

Hot-path cost otherwise looks acceptable. It is one SHA-256, one append, and the replay of a log of typically a few hundred KB, run inside a node hook process that starts anyway. The lock is taken only when a log is created, and its 2 s wait fits inside the collector's 5 s timeout.
