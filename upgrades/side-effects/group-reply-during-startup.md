- **Harm:** The person expecting a reply can be left without an answer during a restart.
- **Smallest change:** Use the existing waiting list only when the server can establish that no delivery took place. Keep the original delivery identifier.
- **Left out on purpose:** No change to the other messengers, no blind resend and no new setting.

# Side-Effects Review — Group: a reply can wait for the server to finish starting

**Version / slug:** `group-reply-during-startup`

**Change class:** correction — corrects: observed: the server could not confirm whether a reply needed to wait during a restart — surface: the reply helper during startup

## Summary of the change

The server supplies a local observation to the existing delivery decision.

## Composition

The single member is upgrades/side-effects/reply-during-startup.md, with its plain record upgrades/side-effects/reply-during-startup.eli16.md and its release fragment upgrades/next/reply-during-startup.md.

## Decision-point inventory

Confirmed non-delivery uses the existing queue. Uncertainty stays unknown.

## 1. Over-block

A late observation may leave a reply unknown. The agent can still check its receipt.

## 2. Under-block

A repeated delivery would be worse than an unknown result. The delivery identifier stays the same.

## 3. Level-of-abstraction fit

Simplest sound route: Keep the decision in the sending helper and the evidence in the server that owns it.

## Framework generality

The installed reply helper works the same way with every assistant.

## 4. Signal and authority

The evidence has one narrowly defined use. It never grants permission to send a message or defeats a refusal. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The same delivery controls and the same helper update policy still apply.

## 6. External surfaces

The existing waiting and unknown outcomes are unchanged.

## 7. Multi-machine posture

The proof comes only from the same local server and uses the clock of that machine. No new data is sent to another machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The change preserves the distinction between waiting and unknown. Echo Bugs will check the outcome on the first naturally occurring example after installation. No restart or live message is requested.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The observation is bounded to twenty seconds. No new background worker or storage is added.

## Evidence pointers

tests/e2e/listen-early-boot-lifecycle.test.ts, tests/e2e/reply-while-server-is-down-lifecycle.test.ts, tests/integration/reply-while-server-is-down.test.ts, tests/unit/boot-readiness.test.ts. Echo Bugs will check the outcome on the first naturally occurring example after installation. No restart or live message is requested.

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

## Second-pass review

**Reviewer:** Echo Bugs independently reviewed the reply helper, its installation and the server handoff. The reviewer checked the final clock change and reread the full decision logic.
**Verdict:** PASS on the code. The reviewer confirmed that the two processes now read a shared clock on macOS with Python 3.9.6. The three cases that exposed the issue require a passing run on the Mac. The existing type check carries over because the final revision changes only the shell script.
Operations also approved the revision. On a Mac with an older Python, the previous draft could never establish that the reply was safe to queue, so it left the outcome unknown as the installed version does today.
Both reviewers compared the changes on the new release base. They confirmed the same additions and removals. The three cases that had failed on the Mac passed there after the clock repair. The startup lifecycle file gained other cases on the new base and needs a fresh run there.
The Mini already ran all six cases in that file with the new base's contents. Operations accepted that evidence.
