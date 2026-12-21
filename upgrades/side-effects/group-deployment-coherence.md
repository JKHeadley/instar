# Deployment project checks

**Change class:** correction — corrects: observed: the command guard could continue without a usable project decision — surface: deployment, push and publication checks on setup and update

## Decision points
The existing command list determines when the local server is consulted. The helper checks the response status and decision. A project block stops the command. A warning supplies context and no authority. Invalid responses stop the command with retry guidance. The installed hook resolves the agent home across worktrees. An unmanaged clone with no configuration gets a visible warning. A managed agent with missing configuration stops.

## Over-block and under-block
A busy or stopped server can delay a valid command. The helper shares a 3.2 second deadline across the initial request, one refresh or connection retry and the final request. A secret read takes at most three seconds. The shortest engine limit is five seconds for the whole shell hook. Load and other rules can consume that margin. The existing classifier distinguishes message text from executable actions. Ambiguous text can still match. Local push blocks run first. A project refusal stops processing before any description lookup. Both success paths require clearance. No new command parser is introduced. Existing safety rules continue after an advisory answer.

## Level of abstraction and self-action
The shared shell code embeds one local request routine. The server retains project policy. The wrapper owns delivery of the final notice.
unbounded-self-action: none added. One input triggers at most two local requests. There is no scheduled work or automatic replay of a deployment.

## Signal vs authority and interactions
A refusal and an unreadable answer cannot grant permission. Tests check the actual header, action, topic, decision and exit, including a warning followed by another rule. Messages contain no response text. This change grants no new approval authority and does not change which conversations are bound to a project.

## External surfaces and multi-machine posture
The helper connects directly to IPv4 loopback without redirects. Each machine needs a matching local server, package and hook. Setup and migration install the same check. Other machines cannot supply evidence for an installation.

## Rollback cost
Restore the previous package and restore its matching hook from the same version before resuming work. The hook carries its request code so a package-only rollback can leave newer behavior active. Verify the restored pair with a disposable project. No persistent format changes.

## Seen before
The command guard already refuses unreadable input. The current change extends that discipline to the project decision.

## Second-pass review
**Reviewer:** No Security Stalls, independent reviewer

The reviewer identified that a short timeout refused normal requests under load. The revised shared deadline passed independent tests with replies through 2.8 seconds, a late reply, a stopped server, a project block and missing or stalled credential storage. The reviewer concurred with the revised implementation for product tests. These observations used disposable fixtures.

The same reviewer checked the embedded version on system Bash with eleven local cases, including a fresh clone, an explicit agent home, a malformed configuration, a delayed answer and an unavailable server. The reviewer concurred for product testing. A separate design reviewer read this record and concurred for isolated checks. Engine delivery still needs verification.
