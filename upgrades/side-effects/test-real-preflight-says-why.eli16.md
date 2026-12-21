# A test that keeps failing now says why

## What happened

One of our tests checks that, after the test runner starts a program and the program starts a helper of its own, everything is cleaned up before the runner reports that it is done. On the M5 test machine this test failed twice in two days, and each time it threw away a full test run of about twenty minutes for a change that had nothing to do with it.

The test can fail for three different reasons: reading the list of running programs took too long, the list could not be read at all, or, when the list was read, a check for a helper that may still be running (the check looks for one; it does not prove one survived). It only said that the cleanup was not confirmed, not which of the three it was. A fix for one of those reasons went in yesterday, and the test still failed, so we cannot tell what is left to fix.

## What changes

When the test fails, its message now names which of the three it was and shows everything the runner reported. Nothing about what passes or fails changes; the test only explains itself.

## How we know it works

The message is built from the same fields the first check in the file already used to explain itself, and the runner reports those fields on every run.
