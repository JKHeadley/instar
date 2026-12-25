<!-- bump: patch -->
# A machine that only watches reports a lost leader

## What Changed

When the leading machine is gone, another machine that is still running can now say so. It writes once after five minutes and once when it is over. It is off unless it is switched on for a machine.

## What to Tell Your User

If my main machine loses power, another one can tell you after five minutes, so you know why nobody answers.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 two machines went silent at 18:12, and the first message of the agent came at 18:26, after the main machine had started again. The tests replay that evening: one message after five minutes, one at the end, none for a restart of two minutes.
