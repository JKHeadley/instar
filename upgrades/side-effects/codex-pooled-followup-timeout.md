# Pooled Codex account-query timeout coverage

Tier 1. This carries the timeout case from [PR #3977](https://github.com/JKHeadley/instar/pull/3977) forward on top of the shared terminal fixture already on main. The recorded production-layout failure did not establish a subprocess timeout as its cause.

- Over-blocking and under-blocking. The simulated timeout is used only for the explicit fixture input. The test checks that an uncertain account lookup cannot route a follow-up into the default account.
- Abstraction and authority. The shared test fixture supplies the error at the child-process boundary. The test exercises the real resolution and delivery decision. There is no change to runtime authority. See [Signal vs. Authority](../../docs/signal-vs-authority.md).
- Interactions. The fixture retains the separate success, unset-variable and other error responses. Registration and cleanup remain with the shared fixture.
- External and cross-machine effects. The test uses only its temporary project and avoids using subprocess timing to create the error. There is no runtime state or replication change.
- Rollback. Revert the test case and its fixture response. There is no data migration.
