# Tests stop borrowing the live agent's spawn slots

Every machine has a limit on how many AI command-line processes may run at once. The limit keeps a list of who holds each slot in one file in the user's home folder, and the live agent on that machine uses the same file.

Tests that reach that limit without setting up their own list were counting the live agent's helpers. When the agent was busy, the test waited five seconds, gave up with "acquire-timeout", and failed a change that had nothing to do with it. They also wrote their own test entries into the live agent's list. Until now each test that hit this was fixed by hand, one file at a time.

Now the shared test setup gives each test process its own empty list in a temporary folder, and the limit uses it whenever the home folder in use is the real one. Tests that already set up a pretend home folder keep using it, so none of them change. A real agent never sets this, so it behaves exactly as before.
