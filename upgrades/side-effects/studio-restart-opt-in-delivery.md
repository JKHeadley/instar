# Side-Effects Review — Machine restart approval delivery

**Version / slug:** studio-restart-opt-in-delivery
**Date:** 2026-12-02
**Author:** Echo
**Second-pass reviewer:** Not required for the routing-only fix. A build reviewer checked the callback path.
**Change class:** correction — corrects: Studio enrolment returned not-delivered and the server logged Telegram send failures — surface: machine restart approval in Telegram

## Summary of the change

The server chooses the configured Chief of Staff topic for the existing enrolment card. Without a configured Chief of Staff topic it selects the lifeline as before. The same adapter sends the card in the same Telegram chat. The source wiring and HTTP tests cover the viewable destination and the two existing callback buttons.

## Decision-point inventory

- Enrolment card destination in server startup wiring. Select the configured Chief of Staff topic before resolving the lifeline topic.
- Enrolment readiness, owner identity, ingress proof, and the nonce. Each check is applied by the existing code.

## 1. Over-block

An absent Chief of Staff topic uses the existing lifeline path. A configured topic that Telegram rejects reports the existing undelivered outcome. A second send to the lifeline would leave two cards when the primary send had an uncertain outcome.

## 2. Under-block

This patch leaves the adapter's existing undelivered outcome and the controller's nonce lifecycle in place. The operational check after rollout is to inspect the offer result before retrying.

## 3. Level-of-abstraction fit

Startup wiring resolves the topic from the existing system-topic registry and uses the existing Telegram transport.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

The controller still owns the decision to apply a verified tap. The routing choice carries no restart authority.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point.

## 5. Interactions

- Shadowing. Callback queries use the same lifeline proof and configured owner, independently of the topic.
- Double-fire. The route chooses one destination for each attempt and preserves the controller's offer ledger.
- Races. The change introduces no shared state.
- Feedback loops. The offer sends through the existing owner-decision notification path.

## 6. External surfaces

Both destinations belong to the configured Telegram chat, whose readers are shared across its topics. The existing card is phone-completable. No schema, settings or routes change.

## 7. Multi-machine posture

Machine-local by design. The card describes the machine issuing it and uses that machine's existing offer and owner-tap records. The card names that machine. No URLs or status surfaces are introduced.

## 8. Rollback cost

Revert the topic selection and ship a patch. Both builds recognize the same nonce format and tap payload, so existing offers continue to use the same state and guard.

## Conclusion

The independent review confirmed that the lifeline forwards taps regardless of topic. The transport test checks that Telegram receives the selected topic and the two existing buttons.
