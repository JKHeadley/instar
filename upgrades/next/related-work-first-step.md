<!-- bump: patch -->
## What Changed

The spec review's related-work step now asks three pilot questions before implementation is committed: what is the smallest useful result; which existing route or simpler approach can answer the first question, and what concrete requirement would it fail; and, if one step is held, what useful work is still allowed now. The answers sit in the spec's Related work section, beside the reuse decisions. It is wording only, with no new review stage or gate, piloted on the next five specs.

## What to Tell Your User

Nothing changes for users. Agents planning a build now name the smallest useful first step and keep allowed work moving when a bigger step is waiting on approval.

## Summary of New Capabilities

- The related-work review asks for the smallest useful first step and the work still allowed during a hold (five-spec pilot).
