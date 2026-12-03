# Round 6: adversarial review of scope-coherence-per-session

**Verdict: SERIOUS ISSUES** (two design findings, both bounded fixes; one more design item is small)

Grounded against origin/main source in this checkout, plus one measurement on the live echo agent home.

## Round-5 findings

| Round 5 | Status |
|---|---|
| R5-1, inherited `INSTAR_SESSION_ID` | Resolved. The hook `session_id` comes first and `INSTAR_SESSION_ID` is only a fallback (item 2). A nested `codex exec` with no `session_id` falls back to the parent's server id, but the parent's file is keyed by its own hook `session_id`, so they don't collide. |
| R5-2, Codex can only count up | Resolved by removal. The Codex checkpoint goes quiet, which is stated, tested and handed to a follow-up with an owner. |
| R5-3, write-surface inventory | Resolved: classified in `WriteDomainRegistry`, and the fixture shrinks. See R6-3 for the file-level part. |
| R5-4, bulk creation through the route | Resolved: the record route refuses once 200 files exist. |
| R5-5, file size | Resolved: paths are cut to 512 characters, with a 4 KB trim. |
| R5-6, the 7-day clock | Resolved: the modification time is set at the rename. |
| R5-7, Codex resume reset | Resolved: no `source` means no reset. |

## New findings

**R6-1 (DESIGN): the 200-file target is far below real volume, so long sessions are the ones evicted (item 6).**
- I measured 836 distinct Claude transcript files (`~/.claude*/projects/-Users-dabombstudio--instar-agents-echo/*.jsonl`) modified in the last 48 hours on this machine.
- With the hook `session_id` keyed per process, every job session, nested `claude -p` and interactive session that counts an action gets its own files. With two files per session, 200 files is about 100 sessions.
- The claim that more than 200 sessions in 48 hours "would be unusual" is false for this agent.
- Hooks now write only when a value changes. So a long interactive session that has spent an hour reading has an old modification time, and "oldest beyond 200" evicts it first. The sessions the nudge exists for lose their count every hour and are never nudged.
- The checkpoint file is written rarely, so it is evicted ahead of its collector file. The cooldown can then vanish inside 30 minutes, and the nudge repeats early. That is a second block the cooldown was meant to prevent.
- Resolution:
  - Size the target to measured volume. Files are about 2 KB, so 2,000 files is about 4 MB.
  - Treat a session's two files as one unit, aged by the newer of the pair.
  - Apply the record route's refusal per session, not per file.
  - Have the DegradationReporter count capacity evictions (as opposed to 48-hour aging) so the limit can be tuned.

**R6-2 (DESIGN): a session-start reset creates files for sessions that never count anything (items 1, 6, 8).**
- "A reset writes both" files. The session-start hook resets on every `startup`, including every headless job and nested `claude -p`.
- Each start therefore creates two empty files before the session does anything. That flood is what drives R6-1's eviction of real counts, and the reset route has no creation refusal.
- Resolution: a reset of a session with no files is a no-op and creates nothing. Only the collector's first counted change creates `<key>.json`, and only the first shown checkpoint creates `<key>.checkpoint.json`. Add a test.

**R6-3 (DESIGN, small): the files rely on `.gitignore` for staying off git-sync (Multi-machine posture).**
- The spec rests "not synced" on `.gitignore` from `init.ts`. But `init.ts:982` appends `.instar/state/` only when `.gitignore` doesn't already mention `.instar/`. The registry's own precedents (`.instar/state/disk-steward/`, `job-anomaly-episodes.json`) are recorded as `onSharedGitSyncedPath: true` with a `FileClassifier` sync exclusion.
- The I9 rule in `WriteDomainRegistry.add()` downgrades a machine-local entry whose story fails validation to `cluster-shared`.
- Resolution:
  - Give the route entries a full story: `logical: 'per-machine-path'`, plus `fileLevel: 'git-sync-excluded'`.
  - Add `.instar/state/scope-coherence/` and the legacy file to the `FileClassifier` exclusions, as the precedents do.
  - Assert in a test that the entries are not in `refusedClassifications`.

**R6-4 (PRECISION): "one writer each" isn't quite true (item 1).** The server's reset writes both files, and `GET /scope-coherence/check` writes the checkpoint file. Concurrent with a hook, either can lose a reset or a prompt record. That is low impact once R6-2 makes resets of empty sessions no-ops, but the spec should say so instead of claiming a single writer.
