<!-- bump: patch -->

## What Changed

When instar resumes a conversation under a different Claude login, Claude Code asks whose account the session belongs to, and instar answers by copying the conversation to the current login. From Claude Code 2.1.347 that screen shows the account's name after its email address. instar's reader required the email to end the line, so it did not recognise the screen and pressed nothing, and the conversation stopped there. The reader now accepts an optional name in brackets after the email, on both the first screen and the confirmation. It still compares only the email, still refuses a screen that names a different login, and still refuses any shape it has not seen.

## What to Tell Your User

When a conversation is moved to another of your subscription accounts, it carries on again instead of stopping at Claude Code's account screen.

## Summary of New Capabilities

None. This is a correction to existing behaviour.

## Evidence

On 18 and 19 Dec 2026, on one of our machines, sessions resumed under another login were logged with the screen as unrecognised, and no key was sent. A throwaway cross-login resume with Claude Code 2.1.347 captured both screens with the name after the email. Replayed through the previous patterns, both returned no match, and with a bare email both parsed. tests/unit/account-owner-dialog.test.ts adds seven cases from those screens: five fail on the previous patterns and all pass with the change.
