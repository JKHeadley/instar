# A test that says only "wrong"

One of our tests opens a real browser and signs in to a practice page with a passkey. On a busy machine it sometimes fails and then passes on the second try. That has happened about eight times since 12 December, and each time the whole line waits for about a minute.

We would like to repair it, but we do not know what goes wrong. When the test fails, it writes only "I expected something else". That is like a teacher who writes "wrong" under a sum and does not say which line.

Yet the test does know more. It holds the step at which the browser stopped and the reason. It just does not write them down. One of its comparisons already does so; the others stay silent, and the last failure was in one of those.

Now all of them write the step and the reason. The test checks exactly the same things as before. It will not fail less often because of this. But the next time it does, we can read why, and then repair the right thing.
