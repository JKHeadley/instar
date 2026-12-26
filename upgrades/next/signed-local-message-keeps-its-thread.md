# A signed message on this machine keeps its conversation

## What Changed

A second signed message from an agent on the same machine stays in the conversation that agent started, and the answer to it is accepted.

## What to Tell Your User

A conversation with another agent on the same machine no longer breaks after its first message, when messages are signed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, with made-up agents: before the change the second message of the same sender was moved and its reply refused. With the change it stays and the reply passes the check. Another signer, a message without a signature and a message over the relay do not get into the conversation. Nineteen new cases. Nine send signed messages with made-up keys through the real route, with the real router, record of conversations and reply check. Five cover the record on disk, five the router alone. Nine of the nineteen are planned to fail without the change. The others are controls: another signer, no signature, the same name over the relay, a conversation handed on to another agent and an older record with only a name. Eleven tests that only send to the changed route ran on this head in the long run (receipt scr-jsignercfix-3218b7c1), not in the screen, and run once more in the joined run: tests/integration/a2a-delivery-wiring.test.ts, tests/integration/attribution-routes.test.ts, tests/integration/messaging-routes.test.ts, tests/integration/threadline-relay-send-priority.test.ts, tests/integration/threadline-responsive-messaging.test.ts, tests/integration/threadline/a2a-backup-routes.test.ts, tests/integration/threadline/ack-never-acked.test.ts, tests/integration/threadline/inbound-id-ledger.test.ts, tests/integration/threadline/relay-send-canonical-remoteagent.test.ts, tests/integration/threadline/relay-send-local-roundtrip.test.ts, tests/integration/threadline/threadline-relay-send-long-wait.test.ts.
