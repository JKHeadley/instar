# Side-Effects Review — Group: restored Codex conversation id, SQLite repair keeps shared packages

**Version / slug:** `group-restored-codex-id-and-sqlite-repair`

**Change class:** correction — corrects: observed: a Codex conversation restored on a machine with tracked message delivery on refused every message, its own first one included; and on 2026-12-21 a test run's repair of the SQLite module deleted every other package from a shared packages folder — surface: a restored Codex conversation accepts messages from the start, and the automatic SQLite repair leaves the other installed packages in place

## Summary of the change

Two independent corrections. A resumed Codex session's record gets its conversation id just before its first message, once the pane is ready. The SQLite module repair runs `npm install` only where package.json names better-sqlite3 or instar, and otherwise repairs the module in place. Tier 1.

## Composition

| Member | Record | Plain record | Release fragment |
|---|---|---|---|
| a restored Codex session records its conversation id | upgrades/side-effects/codex-restored-conversation-id.md | upgrades/side-effects/codex-restored-conversation-id.eli16.md | upgrades/next/codex-restored-conversation-id.md |
| the SQLite repair keeps the other packages | upgrades/side-effects/native-module-repair-keeps-shared-packages.md | upgrades/side-effects/native-module-repair-keeps-shared-packages.eli16.md | upgrades/next/native-module-repair-keeps-shared-packages.md |

They are grouped only to share one full verification. They have no file in common. Each member keeps its own record, unchanged.

## Decision-point inventory

- `SessionManager.recordResumedCodexId` — add — records a known id; it decides nothing about delivery.
- `NativeModuleHealer.betterSqlite3RepairAttempts` — add — invariant: package.json either names one of the two packages or it does not.

## 1. Over-block

None added by either member.

## 2. Under-block

The Codex delivery check is unchanged: without an id or a transcript it still refuses. A folder whose package.json names better-sqlite3 or instar keeps `npm install`, which can still remove packages that file does not account for.

## 3. Level-of-abstraction fit

The path that types the first message knows the resumed id and records it there. One helper builds the repair commands for both repair paths.

## 4. Signal and authority

No new authority. The repair action is narrower. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

None between the members. A resumed session with an id is not counted as never started, and a later hook report of another id still wins. The repair's timeouts, abort signal and result handling are unchanged.

## 6. External surfaces

No route, setting or message changes.

## 7. Multi-machine posture

Machine-local, both: a session record and a machine's own packages.

## 8. Rollback cost

Revert the commit, which undoes both members. No flag, migration or state repair.

## Conclusion

Two small corrections. Neither has had a live run.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Neither member adds an attempt, a loop or a timer. One records a known id; the other makes an existing repair touch fewer packages.

## Evidence pointers

tests/unit/refused-before-typing-cmt2792.test.ts, tests/unit/NativeModuleHealer.test.ts and tests/unit/NativeModuleHealer-invokeFromRemediator.test.ts.

## Seen before

- **Searched:** main's source and tests for `codexIncarnationNeverStarted`, `freshPreRolloutBootstrap` and `setClaudeSessionId`; main's source and scripts for `--no-save`, and the history of the healer file.
- **Found:** 2026-12-05, the never-started restart; 2026-05-29, the change that put `npm install` first in the repair.
- **Differs:** the first member removes the cause for resumed conversations instead of restarting them. The second still tries the prebuilt first, without removing other packages.

## Second-pass review

Each member had its own review, by a different review agent. Neither reviewer read the two together.

### Restored Codex conversation id

**Reviewer:** an independent review agent that read only the patch and a list of questions; the non-author reviewer

Concur, on the second version. On the first version, which recorded the id at launch, the reviewer raised a concern: a second message arriving while Codex was still loading would be typed into a pane that was not ready, and could hold back the first message for up to 15 minutes. The id is now recorded only after the pane reads as ready. The reviewer confirmed that nothing can come between recording the id and typing the first message, and that both tests exercise what they name. Two notes, not blocking: the call after a readiness timeout has no test of its own, and if a session is replaced under the same name at the very moment an old wait ends, the old id could be recorded on the new session until its first turn reports the right one.

### SQLite repair keeps shared packages

**Reviewer:** an independent review agent that read only the patch and a list of questions; the non-author reviewer

Concur. The reviewer read npm's own source: a plain rebuild selects only the named package, runs its install script and removes nothing. They found one narrow layout that healed before and may not now: a shared folder without prebuild-install on a machine with no compiler. Notes on what was already there, not blocking: the from-source attempt passes a flag that makes npm skip the package's install script, so it can report success without compiling, and the kept `npm install` can still remove packages its package.json does not account for. The reviewer ran nothing.
