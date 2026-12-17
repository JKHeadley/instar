# Side-Effects Review — Group: a busy Codex session's pending steer list no longer reads as idle, soft window-used-up wording counts only on an error-style line when the pane has no CLI error frame, and paired machines can report their current Telegram polling

**Version / slug:** `group-steer-list-busy-soft-wall-paired-telegram-polling-status`

**Change class:** correction — corrects: observed: on 16 Dec 2026 a busy Codex session's pending steer list read as idle, so recovery typed /compact mid-task, and ordinary message text set the "window used up" flag on several sessions; on 2026-12-16 a standby could lack a fresh activity report and a cancelled poll start could leave a request running after its pending flag cleared — surface: the Codex turn check and context-exhaustion detection in src/monitoring, and Telegram polling status in src/lifeline, src/messaging, src/commands/server.ts, src/server/AgentServer.ts and src/server/routes.ts

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A busy Codex session's pending steer list no longer reads as idle to the turn check, and when the pane has no existing CLI error frame, the five soft window-used-up wordings count only on an error-style line or the CLI banner | steer-list-busy-soft-wall.md | the two members as one union: the psp broad Mini screen on d22c82e8 (tree bd7ca627 on ec67b805, the code of release 1.3.2223's parent), byte-identical on every manifest path to this release composition, plus focused supplements on the exact composition for the two release-note readers and for ten unit paths the current builder adds |
| An authenticated health request can ask paired machines for their current Telegram polling detail, reporting startup mode and the current loop separately, with retiring requests tracked | paired-telegram-polling-status.md | the two members as one union: the psp broad Mini screen on d22c82e8 (tree bd7ca627 on ec67b805, the code of release 1.3.2223's parent), byte-identical on every manifest path to this release composition, plus focused supplements on the exact composition for the two release-note readers and for ten unit paths the current builder adds |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on release 1.3.2223, commit df7ec1bc; the two members were composed on ec67b805, which has the same tree as the #4740 squash 33b72f74, and re-parented onto the release by a clean merge; the member delta and the release delta are each byte-identical, with patch-ids a510c861 and 3e19cf0b, and the release changed only the package.json and package-lock.json versions and upgrades/ notes; these byte-equality and patch-id claims are for code tree 3b9f7ecb; the one later difference is the steer member's plain overview, which gained its Change class line and a date in its Seen before Found line, with no source or test change
- **Screen reuse:** the broad psp screen on the Mini (failed 0) covers every manifest path byte-identically; the release-note readers upgrade-guide-check and feature-delivery-completeness ran on the exact composition (bsup, 12417 of 12417), and ten unit paths the current builder adds ran on the exact composition (bsup2, 145 of 145); tsc on the exact composition passed
- **Owed to the full run:** real-Chrome tests/e2e/web-chat-durable-outbox-alive.test.ts is owed in full; psp did not run eleven e2e assertions (eight environment-gated skips, three todo), four unit and seven integration assertions, none in a member file
- **Reviewers:** steer list and soft wall: Identity (non-author); polling: Identity and Security Levels (non-author), whose review covered the code and fixtures for testing only, each in its member record; the composition: Jobs and Projects, an independent non-author of both members, static review, concurred on 16 Dec 2026 and ran no tests

## Self-action
unbounded-self-action: none; none added: the turn check only withholds /compact or a respawn in one more busy case, the detector only counts fewer texts, and the paired lifeline writes one small local sample file (lifeline-poll-sample.json) at its existing check and on transitions, read only by an authenticated health request

## Signal vs authority
No authority added: wall detection stays a signal with fewer false positives, the turn check makes existing guards more conservative, and no polling, restart, selection or failover decision reads the polling sample; a retiring request can make activity read unknown, which does not prove standby.

## Multi-machine posture
Each machine gets the changes with its next update. The turn check and detector are machine-local pure functions; each paired machine reports its own polling sample and is checked separately.

## Rollback cost
Revert the commit: a steer list again reads as idle, the five soft wordings again count on any line, and the health endpoint no longer offers current polling detail. No migration is required. Older builds ignore the local sample.

## Seen before

- **Searched:** each member record, the Codex turn check and context-exhaustion detector history, and the polling and standby specifications, plus the main history of the touched files
- **Found:** #4736 (Dec 2026) added the queued-block skip to the turn check; the narration guard for the bare "conversation too long" phrase landed in Nov 2026; #3630 (21 Nov 2026) kept standby startup quiet while preserving emergency restart
- **Differs:** each change is in its own member: the turn check also knows the steer list, the detector extends the narration guard to the five soft wordings, and the polling member reports startup outcome and finishing requests without changing the startup decision

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author — CONCUR on the static b850 composition delta for code 3b9f7ecb. All 20 files match the reviewed members without overlap, and all 1,796 broad-screen paths are unchanged. I verified the supplement and type-check receipts and ran no tests. The real-Chrome outbox case remains due in full.
