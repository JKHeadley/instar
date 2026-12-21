# When a release follows a successful check

Imagine the Studio checks a change and it passes. The change lands on the main branch. Before the Studio looks again, a release updates the version number and release notes. GitHub links the original change to the earlier commit. Asking about the release alone can send the Studio back to run the whole suite again.

The proposed change lets the Studio look back one step. It checks which change landed, which files passed and exactly what the release changed. If that evidence matches, the Studio can mark the release healthy. The saved test result still names the files that actually ran. A missing link or an unexpected edit sends the work back for a full check.

The Studio also keeps track of when it last ran an independent check and how many results it has reused since then. It can reuse up to five results before another independent check is due. A day is the longest it can go between independent checks. Restarting the Studio should preserve the count. Each new result still needs its own proof.

Sometimes a test fails once and passes on a retry. If the Studio knows the same file needed another retry within a day, it requires a fresh check. If part of the history is missing, a signed result from another machine can still qualify. That carries a risk that a repeat went unrecorded.

When main is healthy and the evidence is fresh, the Studio can help test a waiting change. A required check of main still takes priority. There is no new setting to turn on.
