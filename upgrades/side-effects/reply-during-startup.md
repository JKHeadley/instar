# A reply can wait for the server to finish starting: side effects

**Change class:** correction — corrects: observed: the server could not confirm whether a reply needed to wait during a restart — surface: the reply helper during startup

Tier 1. Runtime file: src/templates/scripts/telegram-reply.sh, src/commands/server.ts, src/server/BootReadiness.ts and src/core/PostUpdateMigrator.ts. Test file: tests/e2e/listen-early-boot-lifecycle.test.ts, tests/e2e/reply-while-server-is-down-lifecycle.test.ts, tests/integration/reply-while-server-is-down.test.ts, tests/unit/boot-readiness.test.ts.

- **Harm removed.** The person expecting a reply can be left without an answer during a restart.
- **Smallest change.** Use the existing waiting list only when the server can establish that no delivery took place. Keep the original delivery identifier.
- **Left out on purpose.** No change to the other messengers, no blind resend and no new setting.
- **Over-block and under-block.** Only confirmed non-delivery may use the waiting list.
- **Failure.** Unreadable evidence leaves delivery unknown.
- **Does the server wait?** Only a read can repeat during the bounded check. No repeat send is used as a probe.
- **Layer and authority.** The evidence has one narrowly defined use. It never grants permission to send a message or defeats a refusal. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The proof comes only from the same local server and uses the clock of that machine. No new data is sent to another machine.
- **External surfaces.** The existing waiting and unknown outcomes are unchanged.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** the reply helpers, waiting list, update history and server startup.
- **Who calls it:** the installed Telegram reply script and the server startup path.
- **Reused:** the existing waiting list and delivery identifier.
- **Not used:** a missing receipt alone cannot rule out a delivery.

## Constitution check

One completed run on 27 december 2026 at 16:49 Pacific covered 113 standards and raised two questions. both are answered in the review record.

The check covered 113 standards and raised two questions.

- **Waiting time.** The twenty seconds are the explicit recovery budget in the order from Echo Bugs. They bound the delay in a synchronous reply to a person. Only the local health reading can repeat. A later answer might establish more, but the helper must return an honest unknown result when its budget expires.
- **Proof in use.** The test server is disposable and the messages are invented. Echo Bugs owns the check at an ordinary restart after installation. No live message or restart is authorized for this test. The package does not claim a live delivery was observed.

## Framework generality

The installed reply helper works the same way with every assistant.
