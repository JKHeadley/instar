# One more try when a read fails at hand-off time (plain version)

When a change has passed its tests on the current main branch, we hand it to the part that merges it.
Sometimes, right at that moment, one question to GitHub fails: "what is main now?" or "what are the
branch settings?". Before this change, that one failed question threw the passing result away, and
sometimes even started a whole new test run.

Now the passing result is kept for one more try. As soon as GitHub answers normally again for that
change, it is handed over once more, and every normal merge check runs again. A test that happens to
be running on the same machine does not block that try.

Each change gets only one such extra try. If the try fails too, or ten minutes pass first, the change
is left to the regular merge watcher, which can only find it once that watcher looks through every
open change. Those endings are counted where we can see them.

If this machine stops being in charge while reading main, nothing is assumed: no new test run, and
no other job's lock is touched. Only a main that has really moved asks for new tests.
