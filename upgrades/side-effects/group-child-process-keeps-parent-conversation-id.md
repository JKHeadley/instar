# Side-Effects Review — Group: a helper process keeps out of its parent's conversation record

**Version / slug:** `group-child-process-keeps-parent-conversation-id`

**Change class:** correction — corrects: observed: a helper process started inside a session reported its own conversation id under the parent session, so the record named the wrong conversation for a while, three times within 12 seconds on 20 December — surface: a hook event from a helper process that runs inside a Claude session no longer changes which conversation the parent session is recorded as holding; a restart, a resume, a cleared or a compacted conversation still changes it

## Summary of the change

A hook event from a separate Claude or Codex process below a session's own Claude process no longer replaces the conversation id recorded for that session. The lookups that read the id before any hook follow the same rule.

## Composition

The single member is upgrades/side-effects/child-process-keeps-parent-conversation-id.md, with its plain record upgrades/side-effects/child-process-keeps-parent-conversation-id.eli16.md and its release fragment upgrades/next/child-process-keeps-parent-conversation-id.md.

## Decision-point inventory

- `SessionManager.setClaudeSessionId` — modify — keep the recorded id when the sender is a helper process of the same session.
- `claudeSessionIdFromPidFiles` — modify — skip a record whose process runs below another recorded process in the same pane.
- `dispatchHookEvent` — modify — pass the sender's parent process and the Codex marker to the first of these.

## 1. Over-block

Only a positive match in the process tree refuses an id. A helper's conversation opened in the parent session itself is accepted.

## 2. Under-block

An unknown or ended sender is accepted as before. A record that is already wrong is corrected by the session's next own event, not by this change.

## 3. Level-of-abstraction fit

The check is in the one function that writes the id and in the one lookup that reads the process records.

## 4. Signal and authority

It narrows which event may change a record and grants no new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The decision is a parent link in the process table. No model call or tuned threshold is added.

## 5. Interactions

All other hook consumers still receive every event. Codex sessions are unchanged. The process table cache is shared with the existing probes, and a fresh read renews it.

## 6. External surfaces

Two more fields in the hook reporter's event. No route, setting or stored format changes.

## 7. Multi-machine posture

Machine-local, because sessions and processes belong to one machine.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A bounded correction of one assumption in the hook bridge. No live run.

## Evidence pointers

tests/unit/parent-conversation-id.test.ts (7 of its 10 cases fail on the old code), and tests/e2e/parent-conversation-id-lifecycle.test.ts, which sends a helper's event and the parent's event through a real server.

## Seen before

- **Searched:** merged and open pull requests for `claudeSessionId`, and main's source for every reader and writer of it.
- **Found:** 2026-06-06, #935 (the newest reported id wins, because an id that was kept forever broke recovery after a restart), 2026-10-22, #2288 (one incarnation per injection check), 2026-11-13, #3127 (the id is also read from Claude Code's own process record). Open pull request #4118 only reads the id.
- **Differs:** #935 assumed that every hook event carries the main conversation's id. A separate command-line helper inherits the Instar session id from its environment and breaks that assumption. The newest id still wins, except when the process tree shows that a helper sent it.

## Class-Closure Declaration

| Field | Declaration |
|---|---|
| Defect class | `unbounded-self-action` |
| Closure | `n/a` |
| Reason | The change adds no action that Instar triggers itself: no restart, swap, spawn, retry or kill. It only refuses to overwrite one recorded id, and reads the process table at most twice per hook event. |

## Risk floor

The classifier sets a floor of Tier 2, for one reason: src/core/PostUpdateMigrator.ts changes. That change is two read-only fields in the text of a hook script that every update already overwrites; no migration step is added or changed. The change is declared Tier 1 with a green focused screen and the non-author review below.

## Second-pass review

**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (Echo Bugs), the non-author independent checker

The reviewer agreed with the first version and asked for one change: a process table that is older than the helper must be read again before the decision. That change and its tests were added, and the reviewer agreed with the second version. The reviewer read the code and the proof output and measured the process listing; the reviewer did not run the test runner or the lint.
