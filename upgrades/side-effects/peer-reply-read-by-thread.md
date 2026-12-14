**Change class:** correction — corrects: observed: two replies from another agent were stored but shown to no session under the memory privacy rules, and sat unread for eleven hours because the asking session waited for them to surface — surface: agent-to-agent guidance (awareness entry)

# Side-Effects Review — read a peer reply by thread

**Version / slug:** `peer-reply-read-by-thread`
**Date:** `2026-12-14`
**Author:** `Echo Bugs session`

## Summary of the change

One new awareness entry, `src/data/awareness/peer-reply-read-by-thread.md`. Its title contains "peer", so it is written into the agent-to-agent reference that every agent's instructions point to, for new and existing agents on their next update. It says: after asking another agent a question, check your inbox filtered by that thread ID or read the thread log at your next check, because memory privacy rules can let a reply be stored without showing it to any session. No code, route, config or router behaviour changes.

## Decision-point inventory

None. The change is guidance text only.

## 1. Over-block

None.

## 2. Under-block

The guidance relies on the asking session following it. A refused peer message still reaches no session on its own, and its sender is still told only that it was accepted. That finding is recorded as an open design question for later and is not changed here.

## 3. Level-of-abstraction fit

The gap is the reader's habit: the reply was stored and findable by thread. The text that every agent's sessions read is the place to change the habit. A code-side signal (an inbox notice, a session line or a degradation line) was built and reviewed, then dropped. There was no reader who would act on it within a day, and a session line could not be given a proven authorized receiver.

## 4. Signal vs authority compliance

No signal or authority surface.

## 5. Interactions

The entry describes existing behaviour that Identity verified: `MessageRouter.relay` saves the original envelope as `received` before routing, and `GET /messages/inbox` supports the `threadId` filter. It adds one short title to the capability list (counted against `CLAUDE_MD_CORE_BUDGET_CHARS`).

## 6. External surfaces

Agent instruction text only, on the next update.

## 7. Multi-machine posture

Unified: the same text is written for every agent on every machine through the awareness registry.

## 8. Rollback cost

Delete the file. The text leaves every agent's instructions on their next update.

## Seen before

Searched: git grep over upgrades/ and src/data/awareness/ for "memory privacy", "thread log", "reply from" and "threadId".
Found: 2026-11-18 (spec memory-privacy-agent-places): another agent gets a place of its own instead of a refusal. It states that same-machine peers without a signed fingerprint are still refused. 2026-11 (template core section "Memory privacy"): what a session may remember per audience.
Differs: neither tells a session where to find a peer's reply that the privacy rules kept from it. This entry does.

## Second-pass review

**Reviewer:** Identity and Security Levels (non-author), 14 Dec 2026 09:09 PT, cleared the sentence for accuracy: it verified the threadId filter in GET /messages/inbox and the relay's save of the original envelope before routing, and supplied the wording used verbatim. No router change or session notice.

## Conclusion

One sentence of guidance that closes the reader-side gap behind the 13 Dec miss, with no behaviour change.

## Evidence pointers

- `tests/unit/awareness-entry-registry.test.ts` checks every entry in the folder against the format rules; the claude-md size test checks the budget.
- Not run on the build machine (the test line runs it).
