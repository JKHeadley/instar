# Side-effects review: Antigravity parity, batch 2 (profile change on an Antigravity topic)

**Tier:** 1. About 140 lines of source across five files, plus one new test file. It was found as parity gap G4 in the parity scan (`.instar/state/handoffs/agy-parity-scan-20261203.md`) and verified against the code. Review: CONCUR on the first bytes (2026-12-03 09:57) with one suggestion: `hasConversation` uses the spawn's own resume test. The suggestion was applied, and CONCUR was re-confirmed on diff sha256 45768545f531afc8. Tests: on the Mac Mini, 2026-12-03 10:14, head 84d8f296 (tree 65c3363f, main 79f16491 plus this batch only), two runs and 5 files, 148 tests passed. Run D: antigravity-parity-batch2 12, classifyProfileChange 26, TopicProfileOrchestrator 57. Run E: agy-topic-sessions 30, antigravity-wave3-app-and-interactive 23. Typecheck: the commit's slot-precheck.
**Change class:** correction — corrects: observed: an Antigravity same-engine profile change was disclosed as "recent history only" while the spawn resumed the conversation, and a fresh respawn parked only Claude's and Codex's resume records, so a later switch back to Antigravity resumed a stale conversation — surface: an Antigravity model or effort change is disclosed as keeping the conversation, and an engine switch away from Antigravity sets its conversation aside (restored if the switch is abandoned)

## What changes
1. **`src/core/classifyProfileChange.ts`.**
   - Optional `ProfileSessionState.agyConversationKnown`.
   - A new branch before the gemini/pi continuation: an Antigravity same-engine change with a known conversation is `resume`, `expectedLoss: 'none'`, `freshRespawn: false`.
   - Engine switches are unchanged (always fresh). Absent or false keeps today's continuation.
2. **`src/core/AgyTopicSessions.ts`.**
   - `hasConversation(key)`: the run-log id first, then the recorded id, through `agyConversationPathsContained(entry.home, id)`. This is the same order and test `resolveKnown` applies before a spawn resumes.
   - `take(key)`: like `forget`, but the run log is not swept.
   - `restore(key, entry)`: fills an empty slot only.
   - `agyKeyOfProfileKey`: a bare Telegram topic id becomes `telegram:<id>`; `slack:` and `app:` keys pass through.
3. **`src/core/TopicProfileOrchestrator.ts`.**
   - Optional `AgyResumePort { has, take, restore }`.
   - `sessionState` fills `agyConversationKnown`.
   - The resume step's Antigravity branch re-checks `has()` before the kill. If the conversation is gone, the change becomes a continuation with a fresh start, a loss note and an `agy-resume-degraded` audit.
   - The fresh path takes the Antigravity record into an in-memory `agySetAside` map (one per topic).
   - It is restored on a failed fresh kill whose old engine is Antigravity, and on a breaker revert to Antigravity, with an `agy-resume-restored` audit.
4. **`src/core/SessionManager.ts`.** The `has`, `take` and `restore` wrappers for a profile key.
5. **`src/commands/server.ts`.** Wires `agyResume`.

No new framework-id string literals; the constants from `frameworkFacts.ts` are used. The Stage-B certified closure is unchanged: 157 files, none unclassified, no certified file edited.

## Behaviour changes to know about
- **Same-engine changes:** an Antigravity model or effort change now uses the resume-preserving kill and is disclosed as keeping the conversation. The spawn behaviour itself is unchanged: it already resumed.
- **Engine switches:** a switch away from Antigravity now removes the topic's Antigravity record (kept in memory for a revert). Switching back later starts fresh. That is the honest result the fresh classification already promised.
- **Stale records on Claude topics:** a Claude-to-Claude fresh respawn also takes any Antigravity record the topic holds. On a Claude topic such a record is stale by definition.

## Known limits (tracked)
- The set-aside record is in memory. After a restart, a breaker revert reads `has() === false` and gives a disclosed continuation, never a false promise. Claude's and Codex's parks survive restarts, and persisting this one is a listed follow-up.
- Whether agy honours a new `--model` on `--conversation=<id>` has not been probed live. It affects the model applied, not the history, and it is unchanged by this batch. A live probe is listed for the kept slot.
- A topic with no last-applied record is classified as coming from Claude (an existing edge that Codex shares). An Antigravity topic then counts as a switch and is set aside, which is disclosed honestly.

## Signal vs authority
- No new authority. The classifier reads one more signal, the same resumability test the spawn uses.
- The orchestrator applies the existing park-before-fresh-kill discipline to one more store, with the existing restore points.

## Risks considered
- **A promise of no loss that the spawn does not keep.** Prevented: `hasConversation` uses the spawn's own test, there is a pre-kill re-check, and the spawn's existing lost-resume notice remains.
- **Restore clobbering a newer conversation.** `restore` fills empty slots only.
- **Log loss on take.** `take` keeps the log, and the run-logs prune removes leftovers later.
- **Rollback:** revert this commit.

## Class-Closure Declaration (display-only mirror)
Not applicable. No new self-triggered action. An existing kill switches from fresh to resume-preserving in one case, and an existing park step covers one more store.
