- **Harm:** A paired agent could answer on a new conversation number, leaving the session that asked the question without the answer.
- **Smallest change:** For a signed local reply on an unknown number, check the messages it names. Use the original conversation only when every reference identifies the same destination and both the delivery record and current owner match the verified sender.
- **Left out on purpose:** A later message without a reply reference follows ordinary routing. There is no permanent link between conversation numbers. Relay delivery is unchanged. If the sender name cannot be resolved and the original conversation has no recorded signer, the normal participant check can still send the reply to a separate session. The three changed test files passed together three times on the Mac mini. All 55 cases in the three edited files also passed on GitHub’s Linux runner in run 52838667536.

# Side-Effects Review — Group: keep signed local replies with the original question

**Version / slug:** `group-signed-local-reply-thread`

**Change class:** correction — corrects: observed: A paired agent could answer on a new conversation number, leaving the session that asked the question without the answer. — surface: The asking session can receive the answer and read it in its original conversation history.

## Summary of the change

A signed reply from another agent on this computer can now reach the conversation that asked the question even if the reply arrives under a different number.

## Composition

The single member is upgrades/side-effects/signed-local-reply-thread.md, with its plain record upgrades/side-effects/signed-local-reply-thread.eli16.md and its release fragment upgrades/next/signed-local-reply-thread.md.

## Decision-point inventory

- For a signed local reply on an unknown number, check the messages it names. Use the original conversation only when every reference identifies the same destination and both the delivery record and current owner match the verified sender.
- An individually verified signature can identify the sender in practice mode outside private places. It never grants access to a private place. With signature checking off there is no new link.
- Missing, unreadable or conflicting records leave the original routing rules in force. An automatic acknowledgement without a matching outbound delivery record cannot establish a destination.

## 1. Over-block

If the sender name cannot be resolved and the original conversation has no recorded signer, the normal participant check can still send the reply to a separate session.

## 2. Under-block

Missing, unreadable or conflicting records leave the original routing rules in force. An automatic acknowledgement without a matching outbound delivery record cannot establish a destination.

## 3. Level-of-abstraction fit

Simplest sound route: An individually verified signature can identify the sender in practice mode outside private places. It never grants access to a private place. With signature checking off there is no new link.

## Framework generality

For a signed local reply on an unknown number, check the messages it names. Use the original conversation only when every reference identifies the same destination and both the delivery record and current owner match the verified sender.

## 4. Signal and authority

An individually verified signature can identify the sender in practice mode outside private places. It never grants access to a private place. With signature checking off there is no new link. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing reply and memory policies still decide delivery.

## 5. Interactions

A later message without a reply reference follows ordinary routing. There is no permanent link between conversation numbers. Relay delivery is unchanged.

## 6. External surfaces

The asking session can receive the answer and read it in its original conversation history.

## 7. Multi-machine posture

Only the receiving computer checks its own delivery record and conversation owner. A later message without a reply reference follows ordinary routing. There is no permanent link between conversation numbers. Relay delivery is unchanged.

## 8. Rollback cost

Revert the routing change and the connection to the delivery tracker. No data migration is needed.

## Conclusion

The asking session can receive the answer and read it in its original conversation history. The tests use invented agents and messages. They check delivery to the asking session, a repeated answer, the history client, conflicting references, stored conversations, signature modes and private places.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This reuses the existing decision about whether a reply may enter the linked session. No new message is sent.

## Evidence pointers

tests/unit/ThreadlineRouter-peer-place.test.ts, tests/integration/threadline/local-signer-keeps-its-thread.test.ts, tests/e2e/threadline/a2a-local-route-signed-envelope-alive.test.ts. The tests use invented agents and messages. They check delivery to the asking session, a repeated answer, the history client, conflicting references, stored conversations, signature modes and private places.

## Seen before

A paired agent could answer on a new conversation number, leaving the session that asked the question without the answer.

## Constitution check

On 30 December 2026 at 12:12 Pacific, a completed review checked 113 standards and raised two questions. Both are answered below.

The local route accepts a signed message on the computer that holds the conversation and its session. That computer can check both its own outbound delivery record and the current conversation owner before storing the answer. Another computer may have neither record. Looking up a conversation there could not establish who owns this session here. When the receiving computer lacks the evidence, the message follows ordinary routing. The change neither copies conversations between computers nor changes relay delivery.

The receiver must choose a concrete history before it saves the answer. On 30 December we confirmed that replies were appearing in a separate session and the asking session could not find them. Choosing the first of two different conversations would put the reply in one history without evidence that it belongs there. Matching all the references prevents that choice. It does not reject the letter, delay delivery for approval, or decide whether an agent should answer. A reply that cannot be matched follows the existing route.

## Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** PASS on the code

Codex Builder Two wrote the change. The reviewer matched the patch to the fix and checked that the three test files were identical on the test and implementation commits. The review covered the signed references, the delivery recipient, the present owner and the existing access checks. A verified practice signature counts only outside private places. Relay delivery is unchanged.

A sender name that cannot be resolved on a conversation without a recorded signer can still lead to a separate session. The tests use invented peers. A live exchange remains to be observed after installation.

The reviewer also checked the retry test. It keeps the message identifier and content and signs the next transport separately, so that the delivery test reaches the receiver beyond its signature replay check.

Identity compared the last revision with its predecessor and confirmed that the negative check reads the stored record directly. The positive check still asks for history from the original conversation. The three changed files passed together three times on the Mac mini, with all 55 cases passing on each run.
