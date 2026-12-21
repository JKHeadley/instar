# Side-Effects Review — Group: account move keeps the conversation

**Version / slug:** `group-account-move-keeps-conversation`

**Change class:** correction — corrects: observed: a hand-started account move stopped a topic session whose conversation the target login refused, so it came back empty and was reported as resumed; idle sessions were also refused as busy because Claude Code's own file watcher was counted as work — surface: a hand-started or proactive account move of a Claude session checks the conversation before the stop and refuses if it cannot be carried, a rescue from a full account reports a conversation it could not carry, and an idle session with only Claude Code's file watcher running can be moved

## Summary of the change

An optional account move of a Claude session places the conversation in the target login before the session is stopped, and refuses if it cannot. A rescue from a full account reports a conversation it could not carry. The swap work gate no longer counts Claude Code's own git file watcher as work. Tier 1.

## Composition

The single member is upgrades/side-effects/account-move-keeps-conversation.md, with its plain record upgrades/side-effects/account-move-keeps-conversation.eli16.md and its release fragment upgrades/next/account-move-keeps-conversation.md.

## Decision-point inventory

- `SessionRefresh.refreshSession` — add — for the `interactive-refresh` and `proactive-swap` classes, refuse with `conversation-not-carried` before the stop.
- `QuotaAwareScheduler.onQuotaPressure` — modify — returns `swapped-without-conversation` when the refresh reports the conversation was not carried.
- `ManualQuotaBalance` — modify — the new code is a definite refusal.
- `SessionManager.checkSessionWorkState` — modify — with `residentHelpersIdle`, which only the swap work gate passes, the literal file-watcher processes are not counted; anything under them still is.

## 1. Over-block

A hand-started move off an account at its limit is refused when the conversation cannot be carried. The automatic rescue still moves it.

## 2. Under-block

If only the placement after the stop fails, the session is already stopped and the loss is reported. A session that starts on another account than the one asked for gives no answer about its conversation. Recovery restarts are not refused and do not report it. The existing path for sessions bound to no topic still places the conversation before the busy check; the write order described here applies to topic-bound sessions only. A changed wrapper in a later Claude Code version reads as busy again.

## 3. Level-of-abstraction fit

The check is in the one function that stops and restarts sessions, beside the same check for unbound sessions, and uses the same placement helper.

## 4. Signal and authority

It adds a refusal and grants no new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The decision is the placement helper's own outcome. No threshold or model call is added.

## 5. Interactions

The placement runs only after the intent and rate checks, and the intent is read again after it. A refused proactive move uses the existing failed-attempt back-off. The kill-side readers of the process check are unchanged.

## 6. External surfaces

Two new reason values on the swap result. No route, setting or stored format changes.

## 7. Multi-machine posture

Machine-local, because transcripts, logins and processes belong to the machine that runs the session.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A bounded fix for two faults seen on one evening. No live run.

## Evidence pointers

tests/unit/account-move-keeps-conversation.test.ts (8 of its 14 cases fail on the old code) and tests/unit/mcp-children-are-baseline.test.ts.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `placeResumeTranscript`, `swapped-and-resumed`, `session-busy`, resident helpers of the swap gate and `fsmonitor`.
- **Found:** 2026-12-11, #4570 (a swap is reported only after the restarted session answers), 2026-12-11, #4606 (Codex's resident helper no longer reads as work for the swap gate), 2026-12-12, #4657 (a session's own background tasks no longer block a move), and two open pull requests that conflict with main, #4118 and #4394, which also check the conversation before a move. An unbound session already has the check on main.
- **Differs:** topic-bound sessions get the check that unbound ones have, for hand-started moves as well as proactive ones, and the swap gate learns one more resident helper. This change does not close #4118 or #4394: restating the original brief after a lost conversation, and Codex moves, stay there.

## Second-pass review

**Reviewer:** echo-ladder-operations (Ops), the non-author independent checker

The reviewer held the first version for two faults: the file-watcher pattern also matched altered commands and hid work running under them, and the conversation was placed in the target login before the intent and rate checks. Both were fixed with tests. The reviewer then passed the second version for the new path of topic-bound sessions, with the limits stated above: sessions without a recorded conversation id, a changed destination, and recovery. The reviewer read the diff and ran the pattern check; the wider tests are the author's.
