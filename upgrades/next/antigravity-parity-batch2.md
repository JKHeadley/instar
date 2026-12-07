# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Changing the profile of a conversation that runs on Antigravity now handles Antigravity's saved conversation the way Claude's and Codex's are handled:

- **Same-engine changes keep the conversation, and say so.** A model or effort change on an Antigravity topic already resumed its conversation (the spawn resumes from the topic's own Antigravity record). The profile-change classifier treated every Antigravity change as "recent history only", so the user was told about a loss that did not happen. When the topic has a resumable conversation (the same check the spawn makes before resuming), the change is now a resume with no loss. The orchestrator re-checks right before stopping the session. If the conversation is gone by then, it says so and starts fresh with recent history.
- **Switching engines sets the Antigravity conversation aside.** On a fresh respawn (an engine switch to or from Antigravity), the topic's Antigravity record is set aside, as the Claude and Codex resume records are parked. A later switch back to Antigravity starts fresh instead of resuming a stale conversation. If the respawn is abandoned (the old session would not stop) or the circuit breaker reverts to Antigravity, the record is put back, but only into an empty slot, so a newer spawn always wins.

New internals: `AgyTopicSessionStore.hasConversation / take / restore`, `agyKeyOfProfileKey`, an optional `AgyResumePort` on the orchestrator's dependencies, and an optional `agyConversationKnown` on the profile-change session state. All are optional, so agents without Antigravity are unchanged.

## What to Tell Your User

If one of your conversations runs on Antigravity and you change its model, I now tell you correctly that the conversation carries on. If you move a conversation off Antigravity and later back, it starts clean instead of picking up an old exchange.

## Summary of New Capabilities

Antigravity topics get an honest, history-keeping model change and a clean engine switch, the same as Claude Code and Codex.

## Evidence

tests/unit/antigravity-parity-batch2.test.ts covers:
- The classifier: resume with no loss when a conversation is known; fresh continuation without one; engine switches always fresh; other engines unchanged.
- The store: take keeps the log, restore is durable and never overwrites a newer spawn, and a malformed or missing id means no conversation. It also covers profile-key mapping.
- The orchestrator with a real store and the shared test dependencies: a model change uses the resume kill and sets nothing aside; switching away sets the conversation aside; a failed kill puts it back; a conversation gone at kill time is disclosed as a fresh start.

The existing suites pass unchanged on the Mac Mini: TopicProfileOrchestrator (57), classifyProfileChange (26), agy-topic-sessions (30) and antigravity-wave3-app-and-interactive (23).

Known limits:
- The set-aside record is held in memory. After a server restart, a revert to Antigravity starts fresh, and that is disclosed honestly.
- Whether agy applies a new `--model` to a resumed conversation is not yet probed live. It affects which model answers, not the history, and it is the same as before this change.
