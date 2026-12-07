# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Moving a running conversation from one subscription account to another now proves the conversation can be continued before it stops it, and reports what actually happened (spec: docs/specs/account-move-continuity-repair.md, CMT-2117, Chief ruling 786782fe).

- **Codex resume ids are kept.** `TopicResumeMap` holds one slot per framework (`claude-code`, `codex-cli`), each with the account its id was saved under, so a Codex topic's thread id survives a move and a Claude save never overwrites it. The existence check looks in the recorded account's Codex home. Legacy `CodexResumeMap` entries are imported once into empty Codex slots. The file keeps the legacy top-level Claude fields, so a rollback still reads every Claude id.
- **Proof before the stop.** On an account move, `SessionRefresh` checks before stopping the source, within a time limit: the resume id, the source file, the carrier save and re-read, a content digest, and placement into the target home. If the proof fails, an operator or proactive move is refused (`placement-failed:<why>`) and an automatic reactive move waits (`deferred:no-wall-evidence`). The move goes ahead anyway only on live evidence that the source account cannot serve the conversation (usage wall, expired login, device-limit bench, lost login), and then raises a lost-resume attention item. After three reactive waits in a row, a notice goes to a person instead.
- **Honest results.** Each move records `pending`, `fresh` or `unknown` (`resumed` is reserved for the first-turn confirmer) in a new `SwapContinuityStore`, readable at `GET /subscription-pool/swap-continuity`. `QuotaAwareScheduler` reports `swapped-and-resumed` only for `resumed`. Log lines no longer say "conversation preserved" for a restart that was not checked.
- **The busy-turn gate acts where it is enabled.** The `SwapWorkGate` `dryRun` default becomes false where `subscriptionPool.swapContinuity.enabled` is on, and Codex busy state is read from the rollout file. The operator swap route is classed `interactive-refresh`, so a swap over a live turn is refused rather than waited out.

## What to Tell Your User

When I move one of your conversations to another subscription account, I now check first that it can carry on where it left off. If it can't, and the old account can still serve it, I leave it running and tell you why instead of quietly starting it over. When a move does go ahead, I report honestly whether the conversation continued or started fresh.

## Summary of New Capabilities

Account moves prove a conversation can resume before stopping it, keep Codex conversation ids across moves, refuse or wait rather than lose a conversation, and record each move's real result on a new read-only status list.

## Evidence

Unit tests over 23 files (1456 of 1456 passing on the Mac Mini at 782ab598) cover the per-framework slots and one-time import, the proof steps and every refusal reason, evidence handling and the stranded-wait counter, the continuity store, the Codex turn-state reader, the caller wiring, and the never-silent and proactive-swap paths. The staged pre-commit check passed on the merged tree. A live proof on real Telegram and Slack test channels with a throwaway agent is booked for 7 Dec, before this is called done.

Known limits: `resumed` needs the first-reply confirmer that the Echo Bugs owner is building, so until it lands successful moves show `pending`. A message that arrives in the instant between the last busy check and the stop can have its reply interrupted; the message is not lost, but it is not re-sent automatically.
