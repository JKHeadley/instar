One local check found a discrepancy in text delivered to a terminal session.
Update the existing text cleaner and check both direct and recorded input.
Keep the current delivery rules, permissions and session choices.

# Terminal text handling

**Change class:** correction — corrects: observed: one local check found a terminal text discrepancy — surface: terminal messages

## Summary of the change

Tier 1. One shared function gains five lines and loses one. The change is local and reversible. Two test files check text preparation and simulated typing.

## Decision-point inventory

The cleaner prepares text for a terminal. Session selection and delivery decisions remain with the existing callers.

## 1. Over-block

Tests preserve ordinary multilingual text and complete flag emoji. The terminal path can change unusual character samples. A file is the appropriate way to preserve exact bytes.

## 1b. Simplest robust route

No setting changes the shared function. One change there covers both the initial message and later messages.

## 2. Under-block

The scope is terminal input. File content and stored conversation history are outside this change.

## 3. Level-of-abstraction fit

Both paths already call the shared function. No new routing logic is needed.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md, preparing text confers no permission to send it. The original caller still chooses the session.

## 4b. Judgment-point check

The cleaner makes no model decision. The decision inventory check passed.

## 5. Interactions

Repeated preparation produces the same text in the regression check. A simulated terminal records one typing command and one submission.

## 6. External surfaces

The terminal still takes messages through the existing interface.

## 6b. Operator-surface quality

Owners keep the same controls. No new settings or prompts appear.

## 6c. Delight the user

A message with several languages and emoji keeps its readable content.

## 7. Multi-machine posture

Each server uses the cleaner in its installed version. No shared format or migration changes.

## 8. Rollback cost

A revert restores the previous behavior for new input. It cannot revise text already delivered.

## Self-action

Text preparation creates no job or retry.

## Related work

The original terminal cleaner already handles the first message and later input. This correction uses that same function.

## Seen before

One local reproduction. The tests do not measure the frequency in live sessions.

## Evidence pointers

Three regression checks failed before the correction. All 97 focused tests in five files passed on the matching Node runtime. A narrow type check passed. The simulated test checks commands issued to the terminal. It cannot verify what a live agent read.

## Class-Closure Declaration

unbounded-self-action: n/a. Preparing text schedules no work.

## Second-pass review

**Reviewer:** Operations

Operations verified the governing texts and independently checked the local cases. Rule 57 concerns model judgment. This function is deterministic. Under Rule 26 the checks establish local text handling only. A separate reader in an isolated terminal received the expected text. Rule 62 remains open for live delivery to an agent.
