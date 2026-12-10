# Side-Effects Review — a Codex session at its empty prompt reads idle for profile changes

**Version / slug:** `codex-idle-reader`
**Date:** `2026-12-09`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message 319aa5b3`

## Summary of the change

`codexComposerIdleReading()` (new file src/core/codexIdleReading.ts; it only calls the existing `observeCodexComposerFrame`, so the Stage-B certified CodexComposerAdapter.ts is unchanged) maps the existing composer observation to the topic-profile idle reading: `cleared` (the dim placeholder at the input origin) is confirmed-idle; anything else is busy; no frame is unconfirmed. In server.ts the topic-profile `readIdle` uses it when the running session's framework is Codex CLI, and keeps the Claude Code reader otherwise. Named harm prevented: data lost / work stuck. Profile changes never applied to Codex sessions, so their topics needed a manual end and refresh, which loses the session's in-flight context.

## Decision-point inventory

One decision point: is this Codex session idle enough to be replaced? It is invariant: a deterministic read of the composer frame, failing toward busy.

## 1. Over-block

A Codex screen the adapter cannot read with certainty (an odd layout or a raced capture) reads busy, so the change waits. That is the same behaviour as before this fix.

## 2. Under-block

A Codex session reads idle only when its composer is provably empty and no turn is shown. The replacement then kills an idle session with nothing typed, which is the same guarantee the Claude reader gives.

## 3. Level of abstraction

It reuses the composer adapter that Codex delivery already trusts, through one pure function with unit tests. The server only picks it by framework.

## 4. Signal vs authority

It feeds an existing decision, the §8 kill-time re-confirm. It adds no new action.

## 5. Interactions

`observeCodexComposerFrame` and `captureCodexComposerFrame` are unchanged. The expected digest is empty, so a typed draft can never read as present here.

## 6. External surfaces

None. No route, config, migration, or message to a person.

## 7. Rollback cost

Revert the commit; Codex sessions return to never reading idle.

## Tests

tests/unit/codexIdleReading.test.ts: the placeholder prompt reads idle on every read (5 reads); typed text is busy; a turn in flight is busy; an untrusted frame is busy; no frame is unconfirmed.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 319aa5b3, 11:36 PT 9 Dec: CONCUR at tree 88169872, no named real harm. Checked: idle only on the adapter's 'cleared' (all-dim text at the cursor origin, no turn or approval text, exactly one prompt, a status line below, stable metadata, not in copy mode); every other frame is busy and no capture is unconfirmed; the empty expected digest means a typed draft never reads idle; the capture catches every error; the Claude path is untouched. Worst case: an idle Codex session at an empty prompt is ended for a profile change, with no turn in flight and nothing lost. Notes, not harms: a Codex build on the alternate screen stays busy (today's behaviour); the synchronous capture can hold the event loop up to 4x750 ms per read. One review round, done.


## Revision after screen mc3178

Screen mc3178 was RED only on unit/stage-b-evidence-code-binding.test.ts: CodexComposerAdapter.ts is Stage-B certified code and its fingerprint changed. The function and its tests moved, unchanged in logic, to src/core/codexIdleReading.ts and tests/unit/codexIdleReading.test.ts; CodexComposerAdapter.ts and its test file are back to main byte for byte. Gap Fixes' CONCUR (319aa5b3, tree 88169872) covered this same logic.
