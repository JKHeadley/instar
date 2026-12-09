# A test that means "no time limit" now says so plainly (ELI16)

We recently made the shared "wait until this happens" helper in our tests give more time on a busy computer, while still stopping a little before the test's own overall time limit. The helper works out that overall limit by itself, by asking the test program that is running it. A test can also hand it a limit directly, and our own test of the helper wanted to check the case "there is no overall limit at all".

To say "no limit", that test passed an empty value that the programming language treats the same as "nothing given". But "nothing given" tells the helper to go and look up the running program's limit. On most computers the full test run allows two minutes, which hid the problem. The quick test run before a push only allows ten seconds, so there the helper found that ten-second limit, shortened the wait, and our test of the helper failed on the Laptop, blocking a push even though nothing was wrong.

Now there is a separate, explicit way to say "no limit" (the value null), and the test uses it. Leaving the value out still means "look up the running program's limit", exactly as before, so every real use of the helper behaves the same. The fix only changes the helper's own test and lets the helper accept the explicit "no limit" value. Nothing in the product changes.
