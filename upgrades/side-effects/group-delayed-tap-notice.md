- **Harm:** Someone could see that their answer was on its way, put the phone down and never learn that delivery failed.
- **Smallest change:** Use the existing message loss notice for the verified tap and check the question again before sending.
- **Left out on purpose:** A second failure within 15 minutes is not told again. This applies to identical notices in the same conversation. Device settings control sound. A typed message after a notice may leave the buttons visible unless it replies directly to the question.

# Side-Effects Review — Group: tell you when a tapped answer fails after the pop-up closes

**Version / slug:** `group-delayed-tap-notice`

**Change class:** correction — corrects: observed: a late failure notice was only recorded in the quiet feed — surface: Telegram answer buttons

## Summary of the change

Tie each delayed notice to the verified tap that caused it.

## Composition

The single member is upgrades/side-effects/delayed-tap-notice.md, with its plain record upgrades/side-effects/delayed-tap-notice.eli16.md and its release fragment upgrades/next/delayed-tap-notice.md.

## Decision-point inventory

A repeated callback cannot create a new answer. The adapter handles separate attempts independently, but the final send suppresses repeated text.

## 1. Over-block

An answer recognized in the history suppresses a reminder, even when the original delivery has failed.

## 2. Under-block

A tap that fails before normal logging now counts as recent for other message loss and transfer notices in that conversation for up to fifteen minutes.

## 3. Level-of-abstraction fit

Simplest sound route: Existing owner and question checks still apply.

## Framework generality

A person who taps an answer needs to know when to try again.

## 4. Signal and authority

Observing a tap does not confirm an owner instruction or change any notification settings. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The existing quiet rule checks the tap number in the same conversation. Routine reports remain quiet.

## 6. External surfaces

The existing Telegram conversation receives the notice. A failure leaves the question and buttons intact.

## 7. Multi-machine posture

The receiving adapter records the verified tap in its conversation before either delivery path can throw. The same number follows the notice to the final send.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The first failure reached the simulated Telegram service. A second failure within 15 minutes is not told again. One day after installation, count occurrences of “The answer tap notice was recorded without delivery” and “The answer tap notice could not be sent”. The target for both is zero.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The timer changes the notice only. Late success still updates the original question.

## Evidence pointers

tests/e2e/answer-buttons-alive.test.ts and tests/e2e/telegram-origin-runtime-lifecycle.test.ts. One day after installation, count occurrences of “The answer tap notice was recorded without delivery” and “The answer tap notice could not be sent”. The target for both is zero.

## Seen before

- **Searched:** Both entry paths, the tap handler, notification selection and the final Telegram send.
- **Who calls it:** Direct polling and the forwarding route handle taps on the same question.
- **Reused:** The existing message loss category, the tap number and the check for an answered question.
- **Not used:** A general exception to quiet delivery or a change to the question text.

## Constitution check

The review checked 113 standards and raised four points.

- The fifteen-minute window belongs to the existing notification rule. This change leaves it intact. The five-minute uncertainty notice falls inside it. A later refusal after that notice does not trigger another request.
- The two diagnostic counters show missed sends. Zero alone cannot demonstrate delivery. Check a naturally occurring delayed failure against the outgoing Telegram receipt in the same conversation, without collecting the text. If there is no such attempt, record that delivery remains unverified.
- The lifecycle check exercises the final send using a substitute for Telegram. A real Telegram client and device sound remain unverified. Installation also requires the delayed-start trial.
- The adapter already records taps on normal ingress. Recording the verified tap before handoff lets the same rule check the same number if delivery throws early. A separate path would require changing that rule. For those early failures only, other notices about loss or transfer may now use the tap as a recent message. It grants no new permissions.

## Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code.

The reviewer checked both ways a tap enters the conversation and the final notification decision. The tap gets its own number after the owner check and before delivery can fail. A second failure within 15 minutes is not told again. The three-attempt test reaches the adapter send but stops before the final duplicate check. In the trial, the first notice reached the simulated Telegram service and the second identical notice in the same conversation was suppressed. Replaying the same callback sends nothing extra. A typed reply recognized as an answer suppresses the request to answer again. The notification rules are unchanged. The tests use a substitute for Telegram. A real device may still mute notifications.

The reviewer also checked the two revised lifecycle tests. The five-minute case waits for the notice to finish while delivery remains pending. The final send case checks the complete message including the sender signature. The running program matches the version used in the trial. The direct test pair runs against 143f8d31. The remaining 231 tests target the same program on 6eeec91b. None refers to either changed test. The joined run must include all 130 folder checks.

The direct run counted 821 passing cases across 43 files on 9b6ec071, including the Mac checks. The separate run counted 2,904 passing cases across 231 files on 6eeec91b. The two Mac runs covered the platform-specific files, including the outage notice test skipped on Linux. The additional runs were 52307924512 and 52308463098. The two test lists have no files in common.

The package applies the tested changes to release 1.3.2905. The red and fixed changes were compared by path and by every added and removed line against the versions tested on 143f8d31. Both comparisons matched. The reviewer independently verified both resulting trees.

The combined run found a missing entry in the notification inventory. The replacement adds the sixth site in TelegramAdapter.ts and explains why the delayed notice can sound. It answers the person's own tap after the pop-up has closed. The program and tests are identical to those in da5ab711.

With Telegram simulated and the real quiet rule active, a failed start during a 150-second outage produced one audible notice after seven seconds. The buttons stayed available. A retry arrived once. A typed replacement arrived alone. The trial did not test a delay beyond five minutes or a real Telegram client. A second failure within 15 minutes is not told again.

The first combined run covered 421 files. Its only failure was the inventory assertion. Four cases were skipped. After the inventory correction, the Mini passed all 157 checks in scr-jlateword4G-af485055 and all 786 checks in scr-jlateword4fGm-5c08e510. These overlap with the expanded check and are not added to its total. The earlier middleware test hint concerned an error check in the server middleware, which did not change.
