# Side-Effects Review — Group: Codex account move keeps the thread

**Version / slug:** `group-codex-account-move-keeps-thread`

**Change class:** correction — corrects: observed: a Codex session moved to another subscription account came back with a new thread, while the log said its conversation was preserved — surface: a hand-started or proactive account move of a Codex topic session carries the thread along or is refused before the stop, and the result says resumed only when the new session reports the same thread

## Summary of the change

An optional account move of a Codex topic session places the thread in the target login before the stop, or is refused. After the stop it also copies what Codex wrote while it ended. The result says resumed only when the new session reports the same thread. Tier 1.

## Composition

The single member is upgrades/side-effects/codex-account-move-keeps-thread.md, with its plain record upgrades/side-effects/codex-account-move-keeps-thread.eli16.md and its release fragment upgrades/next/codex-account-move-keeps-thread.md.

## Decision-point inventory

- `SessionRefresh.refreshSession` — modify — for the `interactive-refresh` and `proactive-swap` classes, refuse a Codex move with `conversation-not-carried` before the stop.
- `CodexResumeMap.getMove` — add — a pending move is used only for the session it was written for.
- `QuotaAwareScheduler.onQuotaPressure` — modify — returns `swapped-resume-unverified` until the new session reports the thread.

## 1. Over-block

A move is refused when the thread id is missing or shared, or when the target holds a different version of the thread. The rescue from a full account still moves the session.

## 2. Under-block

Last lines that never settle within about three seconds are missing in the new account; the log says so.

## 3. Level-of-abstraction fit

The check is in the one function that stops and restarts sessions and uses the copy step main already has.

## 4. Signal and authority

It adds a refusal and grants no new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The decision compares files and ids. No model call is added.

## 5. Interactions

A restart between stop and start continues the move.

The Claude resume map no longer stores Codex ids. It stored them under the Claude label, and a Codex restart refuses that label, so a Codex conversation that was not moved got no resume id from this map before and gets none now. It restarts with the written conversation summary, as on main. For a move, the entry in `CodexResumeMap` takes the place of that lookup. The old write could also replace a topic's usable Claude entry; that stops.

Readers of the result reason: `SwapLedger` copies it into the ledger row as text. No source file compares it, so the new value `swapped-resume-unverified` changes no decision.

## 6. External surfaces

One new reason value on the swap result. No route or setting changes.

## 7. Multi-machine posture

Machine-local.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A bounded fix for a loss that happened on every Codex move. No live run.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no move or restart by itself. During a move that was already requested it waits for the conversation file to settle, at most ten short looks, and then continues.

## Evidence pointers

tests/unit/codex-account-move.test.ts and tests/unit/account-move-keeps-conversation.test.ts.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `placeCodexResumeRollout`, `CodexResumeMap`, `swapped-and-resumed` and `conversation preserved`.
- **Found:** 2026-12-07, the open pull request #4394, which covers Codex moves in a wider change and conflicts with main, and 2026-12-20, the account move change for Claude sessions, which this one builds on.
- **Differs:** this takes only the Codex move from #4394, uses the copy step main already has, and adds the wait after the stop.

## Second-pass review

**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (Echo Bugs), the non-author reviewer

The reviewer held the first version for one fault: the copy after the stop could run while Codex was still writing its last lines, and the thread was then dropped. The second version waits for the file to settle and otherwise continues from the first copy. The reviewer agreed to it. After that only the engine name was replaced by its shared constant.
