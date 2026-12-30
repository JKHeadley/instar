# A late answer stays late in the test of the session start

When a conversation with the agent begins, a small script first asks the agent for the wishes the person has told it before. If the agent does not answer in time, the script uses the last list it kept, or it says openly that the wishes are missing. Nobody else gets to see them.

A test checks exactly that. It plays an agent that is too slow. The script waits four seconds, and the played agent answered after five. That was meant to be always too late.

But one second is not much when a computer has thousands of tests to run. If it stands still for a moment, both times are over at once, and the late answer can still slip in. Then the script had an answer, the expected note was missing, and the test reported a fault that was none. On 30 December 2026 that cost two long test runs.

Now the played agent does not look at a clock any more. It gives its answer only when all scripts have ended. That is always too late, however busy the computer is.

Nothing changes in the agent, and nothing is checked less than before.