<!-- bump: patch -->
## What Changed

Record a fixed category and session in the existing refusal log when the first parser result is a refusal. Keep command text out of this record.

## What to Tell Your User

A safety check can stop a command when it cannot tell whether someone is trying to merge a pull request. People reported that even a request to list pull requests was stopped. In one local log we found 817 refusals and 13 admissions. The log recorded when each decision happened, but gave no reason. Those numbers alone cannot tell us how many refusals were mistakes.

The guard now records a reason such as a shell substitution alongside the time and session when the first result from its command reader is a refusal. The session can use that time to check its own history. The new entry leaves the command blank because a single line can contain private text from a different task.

The same commands still pass or stop, and the person running them sees the same explanation. If the guard has already started checking a pull request, it keeps counting decisions without starting another detailed log entry. That leaves the remaining time for the guard to finish. A missing entry is never evidence that a command was safe.

## Summary of New Capabilities

Operators can count first-row parser refusals by reason and session.

## Evidence

The author compared the original and revised scripts on six cases per writer using a stub. All twelve pairs returned the same result and message. A separate 24-case comparison preserved decisions and messages and produced 17 detailed rows with empty command fields.
