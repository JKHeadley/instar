# A new session receives its startup briefing

<!-- bump: patch -->

## What Changed

At the start of a session, a hook prints a briefing: open orders, who the verified operator is, how to answer in Telegram, learned preferences, the conversation so far and more. Claude Code hands a hook's text to the model only up to 10,000 characters. Longer text arrives as a preview of about 2,000 characters. The hook also had only 5 seconds, and a start that needed longer delivered nothing.

The briefing is now shortened to fit, with the essentials first, and the full text is saved in a private file that the session is told to read. The hook has 45 seconds at a start and at a resume, as it already had after a compaction. An update changes the limit on installed agents where it is still exactly 5.

## What to Tell Your User

I now start each session knowing what I have learned about how you like to work and what is still open for you. Until now that part often did not reach me.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Of 32 session starts read on one machine between 18 and 25 December, none delivered the whole briefing: 26 were over the length limit and 6 were cut off at 5 seconds. New cases stand in `tests/unit/recovery-output-fit.test.ts` and `tests/integration/context-budget-claude-recovery-timeout.test.ts`.
