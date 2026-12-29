# Reduce unnecessary requests for help and link to the Notifications feed: side effects

**Change class:** correction — corrects: observed: A reply could ask someone to resume a session the agent could control itself. Two notices mentioned the feed without a way to open it. — surface: People who receive disk warnings, notification summaries or requests for help.

Tier 1. Runtime file: src/core/agent-reach.ts, src/messaging/NotificationSelectivityGate.ts. Test file: tests/unit/notification-disk-push-default.test.ts, tests/unit/notification-job-opt-in.test.ts, tests/unit/reach-aware-false-blocker.test.ts.

- **Harm removed.** A reply could ask someone to resume a session the agent could control itself. Two notices mentioned the feed without a way to open it.
- **Smallest change.** Tell the reviewer that the agent can type in its own sessions. Reuse the daily digest link in disk warnings and overflow summaries.
- **Left out on purpose.** A model can still miss an unnecessary request. The notices keep their existing wording if the address is absent or fails to load.
- **Over-block and under-block.** The reviewer gets one more fact about available controls. The message gate makes the same kinds of decisions as before.
- **Failure.** A model can still miss an unnecessary request. The notices keep their existing wording if the address is absent or fails to load.
- **Does the server wait?** The review uses its existing model call. Adding the link requires no network request.
- **Layer and authority.** The agent gains no new control over sessions and the notification rules stay in place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The sending computer uses its own dashboard address. No command is sent to another machine. The reviewer still needs evidence of access to a particular session.
- **External surfaces.** People who receive disk warnings, notification summaries or requests for help.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** src/core/agent-reach.ts, src/messaging/NotificationSelectivityGate.ts
- **Who calls it:** Outgoing review and notification summaries.
- **Reused:** The list of available controls and the digest address.
- **Not used:** A second address provider would duplicate the digest lookup.

## Constitution check

The check covered 113 standards and raised three questions.

- **Finding the warning.** Both summaries identify the Notifications feed even when no dashboard address is available. If the existing address lookup fails, a person must open the feed manually. Suppressing the notice would hide a disk warning. Guessing an address could direct a person to another machine.
- **Control across computers.** The reviewer learns that the agent can use its own session input. This fact cannot establish that a particular session is reachable from this machine. The ordinary checks for access and availability still apply. No remote control or new permission is supplied.
- **Evidence in the user channel.** The automated checks use invented messages, and the private replay measures the reviewer. Neither establishes delivery on a real device. After installation the reviewer will replay the examples privately. The next ordinary notices must be checked where received. No test message goes to a person.

## Framework generality

Tell the reviewer that the agent can type in its own sessions. Reuse the daily digest link in disk warnings and overflow summaries.
