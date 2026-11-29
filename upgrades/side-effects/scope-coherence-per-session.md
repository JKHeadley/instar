# Side-effects — scope-coherence counter per session

Spec: `docs/specs/scope-coherence-per-session.md` (converged in 15 rounds, approved). Credits outside PR #133 by brianjones, who found the shared counter.

## 1. What files/state does this touch at runtime?

- New per-machine folders `.instar/state/scope-coherence/<machineId|local>/`. Each session has `<key>.json` (written only by the collector) and `<key>.checkpoint.json` (written only by the checkpoint). The key is the first 32 hex characters of the SHA-256 of the hook `session_id`, falling back to `INSTAR_SESSION_ID`.
- Generated hooks, always overwritten on update: `scope-coherence-collector.js`, `scope-coherence-checkpoint.js` and the generated `session-start.sh`. Also `src/templates/hooks/session-start.sh`.
- Server: `ScopeCoherenceStore` runs an hourly sweep of its own machine folder. `GET /scope-coherence` (with `?scope=pool` and `?sessionId=`), the read-only `GET /scope-coherence/check`, and the authenticated `POST /scope-coherence/reset`.
- Migration `migrateScopeCoherencePerSession`. It moves the legacy shared `state/scope-coherence.json` aside to `scope-coherence.legacy-v1.json` and writes a move record. After 7 days the copy and the record are removed through SafeFsExecutor.

## 2. Does it change any functional behavior?

- Each session's checkpoint now counts only its own edits. Before this change one session's edits could trigger another's nudge, and a design-doc read in one session lowered every session's count.
- The session-start reset now sends the auth token, which it never did, so the server refused it. It runs only on `startup` and `clear`, never on resume or compact. It also runs in worktree sessions, because it reads the port from the agent-home config.
- Codex: no Codex hook files change. The checkpoint stays registered on Codex Stop, so the trusted hook slots are unchanged and nothing needs re-trusting. It reads only the Codex session's own count, which no collector writes, so it never fires. Before this change, Codex sessions could be nudged by Claude sessions' edits.

## 3. What happens on failure / weird input?

Every failure leads to a later nudge or an "unknown", never a false nudge:
- a failed write, an unreadable file or a missing machine id;
- a session id longer than 1,024 bytes, which is refused;
- a symlinked entry, which is skipped;
- a peer that does not answer, which reads as unknown, never as zero.
The sweep deletes only exact file-name shapes, in its own folder. It removes a peer's folder only when the registry confirms that machine retired and its files have been idle for 7 days.

## 4. Migration parity — do existing agents get it?

Yes. The hooks are always-overwritten built-ins, so every update rewrites them. `migrateScopeCoherencePerSession` runs right after `migrateHooks` and is idempotent; tests cover repeat runs, the 7-day window and a copy with no move record. The awareness entry `src/data/awareness/scope-checkpoint-per-session.md` reaches every agent through the feature-notes rebuild.

## 5. Could it spam / flood / burn resources?

No. A file is written only when a value changes, starting from the session's first edit. The sweep is hourly. It caps each machine at about 1,000 sessions (about 4 MB) and evicts sessions idle for 48 hours. It sends no notices or messages.

## 6. Rollback / off-switch?

Revert. The previous hooks come back on the next update, and the legacy file stays readable for 7 days. There is no config switch, which is the same as before.

## 7. Concurrency / ordering?

- Each file has exactly one writer hook, and writes are atomic (exclusive temp file, then rename).
- Two increments from parallel tool calls in the same batch can collapse into one. This is accepted, stated in the spec and pinned by a test.
- A `resetAt` guard drops a collector write that started before a reset.
- Each machine writes only in its own folder, so machines sharing files never overwrite each other.

## Signal vs. Authority

The counter is a signal. This change only narrows which edits feed it, and adds no new blocking decision. The existing first-Stop block is unchanged; it is tracked as its own follow-on, `docs/specs/scope-checkpoint-signal-only.md`. `src/templates/hooks/session-start.sh` is re-declared as non-blocking in `scripts/blocking-decision-surfaces-baseline.json`: the reset is best-effort and the hook still exits open.

## Blast radius

The scope-coherence nudge on every agent, both Claude and Codex sessions. The worst case is a delayed nudge, never a false one.

## Review

Three independent code reviews ran on 29 Nov. The second's must-fix item, a hole in the Codex re-arm, was resolved by reverting all Codex changes. The third reviewed the final staged tree and CONCURRED with no must-fix or should-fix findings.

Tests run before commit:
- Mac Mini: 13 files, 227 of 227 tests.
- Studio: `tsc` clean, and the builtin manifest test passes 10 of 10.
