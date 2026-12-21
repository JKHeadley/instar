# Side effects of keeping a helper's conversation id out of the parent's record

**Change class:** correction — corrects: observed: a helper process started inside a session reported its own conversation id under the parent session, so the record named the wrong conversation for a while, three times within 12 seconds on 20 December — surface: a hook event from a helper process that runs inside a Claude session no longer changes which conversation the parent session is recorded as holding; a restart, a resume, a cleared or a compacted conversation still changes it

Tier 1, below the classifier's floor of 2, which comes only from the hook script text in src/core/PostUpdateMigrator.ts; no migration step changes. Five runtime files change: src/core/SessionManager.ts, src/monitoring/sessionUsageLimitEvidence.ts, src/server/hookEventDispatch.ts, src/commands/init.ts and src/core/PostUpdateMigrator.ts. The last two hold the same hook reporter text and must stay equal.

- **Over-block.** An id is refused only when the process tree shows a separate claude or codex process below the session's recorded one, or when a Codex thread reports into a Claude session. If a person opens a helper's conversation in the parent session itself, its id is accepted, because no refusal is remembered.
- **Under-block.** With no process record, an ended sender, a failed process listing or an unknown program name, the id is accepted as before.
- **Layer and authority.** The check sits in the one function that writes the id, and in the lookup that reads Claude Code's own process records. It grants no new power to act. See docs/signal-vs-authority.md.
- **Interactions.** Event storage and all other hook consumers still receive every event. Origin binding and the usage ledger no longer see a refused id. Codex sessions keep their own path.
- **Cost.** While a helper is active, each of its events differs from the recorded id, so each one can read the session's process records and the process table. The table is cached for a short time; the reviewer measured 0.03 seconds per uncached read on a machine with about 1,000 processes. A sender missing from the cached table causes one more read.
- **External surfaces.** The command hook reporter sends two more fields, `reporter_ppid` and `codex_thread`. No route, setting or stored format changes.
- **Migration.** The hook reporter is a built-in script that every update overwrites. An agent with the older script keeps the older behaviour for helpers that have no process record.
- **Multi-machine posture.** Machine-local: sessions, processes and their records belong to one machine.
- **Rollback.** Revert the commit. There is no flag, migration or state repair.

## Seen before

- **Searched:** merged and open pull requests for `claudeSessionId`, and main's source for every reader and writer of it.
- **Found:** 2026-06-06, #935 (the newest reported id wins, because an id that was kept forever broke recovery after a restart), 2026-10-22, #2288 (one incarnation per injection check), 2026-11-13, #3127 (the id is also read from Claude Code's own process record). Open pull request #4118 only reads the id.
- **Differs:** #935 assumed that every hook event carries the main conversation's id. A separate command-line helper inherits the Instar session id from its environment and breaks that assumption. The newest id still wins, except when the process tree shows that a helper sent it.
