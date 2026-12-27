# A report waits for a sleeping conversation

## What Changed

Before: a report to a conversation that was not running was given up after five minutes. After: it waits until the conversation runs again, at most for the time limit of its kind (a handoff 8 hours, a request 2 hours, an info or a query 30 minutes, a response 15 minutes). After that the sender hears why.

## What to Tell Your User

When one of my work sessions sends a report to another one that is not running, the report now waits for it instead of being dropped after five minutes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-26 sixteen reports between sessions of one agent were given up, because the receiving conversation was not running in the five minutes after they were sent. All five letters lost since that evening were reports as well. Some carried a rule or an instruction for the receiver. New cases: three in tests/integration/message-starts-closed-conversation.test.ts (it waits, starts nobody and arrives; it ends at its own limit and the sender hears why; a name without a conversation is refused as before). On the code before this change exactly the 2 planned cases of the test files fail, both on what they check; the 54 others pass. With the change, joined with main of 2026-12-27, all 56 pass, the ratchets with silent fallbacks and fixed waits 25 of 25, and altogether 64 test files with 1180 of 1181. The one other case is switched off in the repository. Types of the whole program are green, and all 58 lint steps passed. The cases use the real store, router and retry part with a stand-in for the typing into a session and a moved clock. No case waits hours of real time.
