# Round 4: adversarial review of scope-coherence-per-session

**Verdict: SERIOUS ISSUES**

Grounded against origin/main source in this checkout.

## Findings

**A1 (DESIGN): the spec is wrong about how reset behaves today (Problem statement, §5, §6).** Both session-start resets send no `Authorization` header. One is the installed hook from `PostUpdateMigrator.getSessionStartHook()` (`curl -s -X POST .../scope-coherence/reset`, about line 21959). The other is `src/templates/hooks/session-start.sh:53`, which resolves `AUTH_TOKEN` but uses it only for `/health`. `authMiddleware` has no loopback or route exemption for this prefix, so any install with a token configured gets a 401 and resets nothing. The real defect is the reverse of the one described: the shared count, `sessionStart` and cooldown are never reset, so they build up across sessions indefinitely. That makes the reason for the bare-reset 400 ("old hook clears others") moot. §6's legacy-template change would also still get a 401. Resolution: restate the defect from the source. Have §6's template send the bearer, or append directly as the generated hook does. Add a test that the start path really resets a populated log on an authenticated install.

**A2 (DESIGN): the Codex fallback breaks "same log on every event" and can flood the logs (§3, §4).** In the branch where Codex `session_id`s differ between events, the order is `INSTAR_SESSION_ID` first. A hand-started Codex session has no `INSTAR_SESSION_ID`, so it falls through to the unstable `session_id`. Each event could then create a new log. Each new log takes the creation lock and evicts the oldest logs, which crowds out other sessions' real logs. Resolution: in that branch, use `INSTAR_SESSION_ID` only, and do nothing when it's absent. Count log creations in the retention counters.

**A3 (DESIGN): a torn line can lose a scope read (§1, §2).** If a process is killed or the disk fills mid-append, it leaves a partial line with no trailing newline. The next append is then glued onto it, so both events fail to parse, possibly including a `scope-read`. That contradicts §2 ("a document read can't be lost"). Replay's handling of bad lines isn't specified. Resolution: replay skips unparseable lines. The writer starts a line with `\n` when the file doesn't end in a newline, or always writes `\n{...}\n`. Add a test for this.

**A4 (DESIGN): a failed append on the checkpoint can block every turn (§2, §9).** If the `checkpoint-shown` append fails (disk full, permissions), §2 says the hook "exits 0" but doesn't say whether it still blocks. If it does, the cooldown is never recorded, and every later normal Stop blocks for a turn. Resolution: block only after the `checkpoint-shown` append succeeds; otherwise allow with empty stdout.

**A5 (DESIGN): the hourly sweep sits on the hot path (§4).** "At most once an hour per session" needs a marker the spec doesn't name. If the sweep waits up to 2 seconds for the lock the way creators do, then a dead creator's lock (taken over only after 30 seconds) stalls every PostToolUse in every session. Resolution: the sweep only tries the lock once and never waits. Name the hourly marker (for example the mtime of one file).

**A6 (PRECISION): a second migration run can overwrite the legacy copy (§7).** If an old server process recreates `scope-coherence.json` mid-update, a second run renames it over `scope-coherence-legacy-v1.json`. Skip the rename when the target exists.
