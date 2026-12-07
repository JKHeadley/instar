# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A Slack connection that misses its 15-second window at server start no longer turns Slack off until the next restart. Before, the timeout failed the whole Slack start: the server dropped the Slack adapter for the life of the process, even though the connection kept retrying in the background, and the agent showed Slack as served only through another machine. Now the start goes on without waiting, every part of Slack is wired, and the existing reconnect backoff finishes the connection when the link recovers. Messages that arrived in the meantime are recovered the same way as after any reconnect. If Slack is still not connected a minute after start, it is reported as down, and that report clears itself when Slack connects. A bad or revoked Slack token still fails the start and is reported clearly. The connection request and the bot identity read now have their own time limits, so a hung request on a poor link falls into the retry instead of waiting forever. The timed-out dial no longer leaks its timer. Degradation reports gain a resolved mark (resolveFeature), so health stops showing a problem once it is over.

## What to Tell Your User

If your network is slow or flaky when I restart, Slack now comes back on its own as soon as the connection gets through, instead of staying off until my next restart. Any Slack messages you sent in that gap are picked up when it reconnects.

## Summary of New Capabilities

None new: Slack's start now tolerates a slow first connection (CMT-2842). `SlackAdapter.bootConnectPending` reads whether the boot connection is still being retried.

## Evidence

Seen live 6 Dec 2026 on the Laptop: restarted 10:10 PT, server-stderr.log line 4060 'Slack init failed: Slack Socket Mode connection timeout after 15s'; 35 minutes later GET /channels still read user-slack 'Agent channel works through Mac Studio 2' and Slack never came back. The Safe Build Updates gate log laptop-1036-update-gates.log records the same event as an unapproved fault, which would roll back a good install. New tests: unit (budget helper and adapter start: in-budget, late connect, still-down alarm, permanent error before and after the budget), integration (real adapter and Socket Mode client against a local WebSocket server: /channels reads working once the late connect lands), and an e2e on the production AgentServer path.
