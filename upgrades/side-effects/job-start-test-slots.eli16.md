# A test whose own job could not get a place

One of our tests starts a complete small Instar server, asks it to run a job, and checks that the job really starts with the right options. The server in this test could run only two jobs at the same time.

A fresh server also brings its own built-in jobs. Some of them run every five minutes. If the test's server happens to start exactly at such a moment, for example at five past one, the built-in jobs begin as well and can take both places. The test's own job then has to wait in line.

Normally that wait is short, because the test gives the built-in jobs a pretend program that ends at once. On 23 December 2026 it was not short. Two built-in jobs kept both places for more than a minute, the test's job did not start within the 90 seconds the test allows, and three checks failed together. The change being tested had nothing to do with it, but it lost its full test run of about 20 minutes.

Now the server in this test has ten places instead of two. A few built-in jobs can no longer keep the test's job waiting. The test never checked the number of places, so it proves as much as before.

We do not know yet why the two built-in jobs stayed open. The bigger number does not explain that and must not hide it. One suspect is a change that landed earlier the same night: when the server gets an unclear answer about whether a session is still open, it now keeps the session, where it used to count it as ended. That is written down in the record of this change as an open question. On our own server, nearly all real jobs of the last three days have a recorded end.

Nothing in the product changes. To undo this, revert it.
