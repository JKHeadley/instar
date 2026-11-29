# Round 5: adversarial review of scope-coherence-per-session

**Verdict: SERIOUS ISSUES** (three design findings, each small to fix)

Grounded against origin/main source in this checkout.

## Round-4 findings

| Round 4 | Status |
|---|---|
| A1, the unauthenticated reset | Resolved. The Problem statement is corrected, item 8 adds the bearer token and limits the reset to `startup`/`clear`, and the 401 is pinned in a test. |
| A2, Codex fallback to an unstable id | Resolved. Item 2 leaves the session untracked unless the payload test shows the id is stable. |
| A3, torn lines | Resolved. Logs are gone; whole-file writes go through tmp and rename. |
| A4, blocking after a failed write | Resolved by item 9. |
| A5, hourly sweep in the hooks | Resolved. The sweep moved to the server (item 6). |
| A6, second migration run overwrites the legacy copy | Resolved by item 10. See R5-6 for a small residue. |

## New findings

**R5-1 (DESIGN): an inherited `INSTAR_SESSION_ID` merges a child process into its parent's count (item 2).**
- Item 2 now prefers `INSTAR_SESSION_ID` over the hook's `session_id`.
- That variable is a process environment variable. SessionManager sets it with `tmux -e`, so every child of a server-spawned session inherits it, including a nested `claude -p` or `codex exec` run in the same project, which loads the same project hooks.
- The nested session's SessionStart (`source: startup`) then resets the parent's count.
- The nested session's edits also add to the parent's count, so the parent can get a nudge for work it didn't do. That is the original defect, now between parent and child.
- Resolution: for Claude, prefer the hook's `session_id`, which is per process, and use `INSTAR_SESSION_ID` only where the hook input has no stable id (Codex). Add a test: a child with the same `INSTAR_SESSION_ID` but a different `session_id` leaves the parent alone.

**R5-2 (DESIGN): Codex can only count up, so its nudges are false (item 4).**
- Codex has no `Read` or `Skill` tool. It reads specs through `exec_command` (`cat`, `sed -n`), which item 4 treats only as a read-only, uncounted command.
- So nothing ever lowers a Codex session's count. Any Codex session that does 20 edits gets nudged every 30 minutes however many specs it reads. That contradicts the spec's "later, never false" posture.
- Separately, Codex puts the command in `tool_input.cmd`, not `command` (`installCodexHooks.ts` comment; `PostUpdateMigrator.ts` near lines 22117 and 23689). If the collector reads only `command`, it sees an empty string, and every `exec_command` falls under the 10-character floor, so it is never counted.
- Resolution:
  - Read `cmd` or `command`.
  - Treat a read-only `exec_command` whose arguments name a scope-document path as a scope read.
  - Treat a read of a grounding skill's `SKILL.md` as grounding, or state plainly that Codex nudges can be false.
  - Add generated-hook tests for both cases.

**R5-3 (DESIGN): `write-surface-inventory.json` can't take this entry (Multi-machine posture).**
- That fixture lists unclassified mutating routes, not directories.
- Its ratchet (`write-domain-conformance-ratchet.test.ts`) only lets it shrink: "may NEVER be added here".
- `POST /scope-coherence/record` and `POST /scope-coherence/reset` are already on it (lines 242–243).
- Resolution: classify both routes in `WriteDomainRegistry` (`session-scoped`, or `machine-local` with the convergence story I9 requires) and remove them from the fixture.

**R5-4 (PRECISION): the record route can create files in bulk.** Any bearer caller looping over new `sessionId` values can create files without limit between hourly sweeps. Have the route refuse to create a file once 200 exist.

**R5-5 (PRECISION): "under 2 KB" isn't enforced.** `sessionDocsRead` holds 20 paths of any length. Cap each stored path (for example at 512 characters), or drop the 2 KB claim.

**R5-6 (PRECISION): the 7-day legacy rule may delete the copy on first run.** `rename` keeps the old modification time, so a flat file untouched for 7 days is deleted by the same run that renamed it. Date the legacy copy from the rename, for example with a `utimes` at rename time.

**R5-7 (PRECISION): Codex resume may reset the count.** If a Codex SessionStart payload has no `source`, the hook falls back to `startup`, so every Codex resume resets the count. That errs toward a later nudge, but the payload test should record Codex's actual `source` values.
