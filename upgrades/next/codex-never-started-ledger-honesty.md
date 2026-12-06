# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Five fixes to how messages reach Codex sessions under Stage B (CMT-2795). A Codex session whose first message was never sent (no rollout id) is now restarted once, through the shared session-refresh path, when it refuses a message; at most once per session name every six hours. A session's first message is no longer deferred behind older unanswered rows of its conversation when nothing is being typed into the pane, so a blank session can start. A message that the session's delivery queue accepted without typing it is now recorded as "queued for session X: accepted by its delivery queue, not typed yet" instead of "injected into session X". The prepared-row drain closes (prepared to dispatch-failed) a row queued more than 15 minutes before its session started, and logs it to `.instar/logs/stale-prepared-closeout.jsonl`, instead of typing it into the new session; the agent message queued for that session is marked failed with the reason, and any other closed message gets one grouped notice in its conversation (through the existing inbound-loss router) asking to resend anything still needed; both are replayed from the close log at boot. A Codex session that never starts is restarted at most three times, then reported once. The submit check now skips a leading banner line when it takes its marker, and only reads the live input line, so a delivered Codex message is no longer read as unsubmitted.

## What to Tell Your User

Messages to my Codex sessions are more dependable now. A session that got stuck before it ever started now restarts itself once and starts receiving messages. Old messages that were meant for an earlier session are no longer typed in days late; if that happens to one of yours, I tell you so you can send it again. When a message is waiting its turn, my records now say it is waiting rather than calling it delivered.

## Summary of New Capabilities

A Codex session stuck before its first turn restarts itself once, keeping its conversation.

## Evidence

Studio, 5 Dec 2026: echo-solving-puzzles refused nine messages over eleven hours; Scaling (conversation 145097) never got its first turn; 46 messages were labelled "injected" but never typed; 69 stale prepared rows (oldest 30 Nov) waited for replaced sessions; the submit check reported delivered messages as unsubmitted. Tests: tests/unit/codex-never-started-restart.test.ts, tests/unit/codex-never-started-policy.test.ts, tests/unit/earlier-session-closeout-cmt2795.test.ts, tests/integration/codex-never-started-recovery-cmt2795.test.ts, tests/unit/codex-ledger-honesty-cmt2795.test.ts, tests/unit/queued-not-typed-label-cmt2795.test.ts, tests/unit/injection-marker-live-line-cmt2795.test.ts, tests/integration/codex-stale-rows-http-cmt2795.test.ts, tests/e2e/codex-never-started-alive-cmt2795.test.ts.
