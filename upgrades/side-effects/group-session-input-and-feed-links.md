- **Harm:** A reply could ask someone to resume a session the agent could control itself. Two notices mentioned the feed without a way to open it.
- **Smallest change:** Tell the reviewer that the agent can type in its own sessions. Reuse the daily digest link in disk warnings and overflow summaries.
- **Left out on purpose:** A model can still miss an unnecessary request. The notices keep their existing wording if the address is absent or fails to load.

# Side-Effects Review — Group: reduce unnecessary requests for help and link to the Notifications feed

**Version / slug:** `group-session-input-and-feed-links`

**Change class:** correction — corrects: observed: A reply could ask someone to resume a session the agent could control itself. Two notices mentioned the feed without a way to open it. — surface: People who receive disk warnings, notification summaries or requests for help.

## Summary of the change

Tell the reviewer that the agent can type in its own sessions. Reuse the daily digest link in disk warnings and overflow summaries.

## Composition

The single member is upgrades/side-effects/session-input-and-feed-links.md, with its plain record upgrades/side-effects/session-input-and-feed-links.eli16.md and its release fragment upgrades/next/session-input-and-feed-links.md.

## Decision-point inventory

The reviewer gets one more fact about available controls. The message gate makes the same kinds of decisions as before.

## 1. Over-block

A model can still miss an unnecessary request. The notices keep their existing wording if the address is absent or fails to load.

## 2. Under-block

The reviewer gets one more fact about available controls. The message gate makes the same kinds of decisions as before.

## 3. Level-of-abstraction fit

Simplest sound route: The review uses its existing model call. Adding the link requires no network request.

## Framework generality

Tell the reviewer that the agent can type in its own sessions. Reuse the daily digest link in disk warnings and overflow summaries.

## 4. Signal and authority

The agent gains no new control over sessions and the notification rules stay in place. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing reviewer assesses whether a request is necessary. The extra fact about session input adds no new model call.

## 5. Interactions

Private replay measured the effect on model choices. The automated checks verify the input to the reviewer and the links.

## 6. External surfaces

People who receive disk warnings, notification summaries or requests for help.

## 7. Multi-machine posture

The sending computer uses its own dashboard address. No command is sent to another machine. The reviewer still needs evidence of access to a particular session.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Tell the reviewer that the agent can type in its own sessions. Reuse the daily digest link in disk warnings and overflow summaries. After installation, replay the examples privately and check both notices with and without a dashboard address.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. After installation, replay the examples privately and check both notices with and without a dashboard address.

## Evidence pointers

tests/unit/notification-disk-push-default.test.ts, tests/unit/notification-job-opt-in.test.ts, tests/unit/reach-aware-false-blocker.test.ts. After installation, replay the examples privately and check both notices with and without a dashboard address.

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

## Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer verified that the model sees the existing session control and that both notices use the same address as the digest. A missing address leaves the notice intact. The effect on model decisions was measured separately and may vary.
