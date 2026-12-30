# Keep signed local replies with the original question: side effects

**Change class:** correction — corrects: observed: A paired agent could answer on a new conversation number, leaving the session that asked the question without the answer. — surface: The asking session can receive the answer and read it in its original conversation history.

Tier 1. Runtime file: src/threadline/ThreadlineRouter.ts, src/commands/server.ts. Test file: tests/unit/ThreadlineRouter-peer-place.test.ts, tests/integration/threadline/local-signer-keeps-its-thread.test.ts, tests/e2e/threadline/a2a-local-route-signed-envelope-alive.test.ts.

- **Harm removed.** A paired agent could answer on a new conversation number, leaving the session that asked the question without the answer.
- **Smallest change.** For a signed local reply on an unknown number, check the messages it names. Use the original conversation only when every reference identifies the same destination and both the delivery record and current owner match the verified sender.
- **Left out on purpose.** A later message without a reply reference follows ordinary routing. There is no permanent link between conversation numbers. Relay delivery is unchanged. If the sender name cannot be resolved and the original conversation has no recorded signer, the normal participant check can still send the reply to a separate session. The three changed test files passed together three times on the Mac mini. All 55 cases in the three edited files also passed on GitHub’s Linux runner in run 52838667536.
- **Over-block and under-block.** If the sender name cannot be resolved and the original conversation has no recorded signer, the normal participant check can still send the reply to a separate session.
- **Failure.** Missing, unreadable or conflicting records leave the original routing rules in force. An automatic acknowledgement without a matching outbound delivery record cannot establish a destination.
- **Does the server wait?** The receiver checks existing records before saving the answer. It adds no timer, network request or retry.
- **Layer and authority.** An individually verified signature can identify the sender in practice mode outside private places. It never grants access to a private place. With signature checking off there is no new link. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the receiving computer checks its own delivery record and conversation owner. A later message without a reply reference follows ordinary routing. There is no permanent link between conversation numbers. Relay delivery is unchanged.
- **External surfaces.** The asking session can receive the answer and read it in its original conversation history.
- **Rollback.** Revert the routing change and the connection to the delivery tracker. No data migration is needed.
- LIVE: on installation for verified local replies

## Seen before

A paired agent could answer on a new conversation number, leaving the session that asked the question without the answer.

## Constitution check

On 30 December 2026 at 12:12 Pacific, a completed review checked 113 standards and raised two questions. Both are answered below.

The local route accepts a signed message on the computer that holds the conversation and its session. That computer can check both its own outbound delivery record and the current conversation owner before storing the answer. Another computer may have neither record. Looking up a conversation there could not establish who owns this session here. When the receiving computer lacks the evidence, the message follows ordinary routing. The change neither copies conversations between computers nor changes relay delivery.

The receiver must choose a concrete history before it saves the answer. On 30 December we confirmed that replies were appearing in a separate session and the asking session could not find them. Choosing the first of two different conversations would put the reply in one history without evidence that it belongs there. Matching all the references prevents that choice. It does not reject the letter, delay delivery for approval, or decide whether an agent should answer. A reply that cannot be matched follows the existing route.

## Framework generality

For a signed local reply on an unknown number, check the messages it names. Use the original conversation only when every reference identifies the same destination and both the delivery record and current owner match the verified sender.
