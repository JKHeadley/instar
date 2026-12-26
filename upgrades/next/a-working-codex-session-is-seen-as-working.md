# A working Codex session is seen as working

## What Changed

Before a Codex session is closed for running too long, the server now sees whether it is still writing.

## What to Tell Your User

A long-running Codex session that is still working is now recognised as working, also when it runs under one of several accounts.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026 every running Codex session that was looked at had its record under the folder of an account, none in the default folder. The searches that found nothing opened folders 138,700 times in 96 minutes, about 28 seconds an hour. The new way asks the terminal program once for each check, about 6 milliseconds instead of about 14, so about half goes away, not all. No session was found that had been closed wrongly in the last seven days. Six new cases with real folders and the real search; only the terminal program is answered by the test. A whole monitoring round keeps a session whose record grows, and closes one whose record has gone quiet. The idle clock gets the real time of the last write. A record that is missing gives no evidence: the same record in another folder does not answer, and no folder is opened twice. The default folder still works, and a session without a saved number asks nothing. Four of them fail without the repair. Three show the fault. The fourth, the default folder, fails only in the test: the old search asks for the home folder in a way the test cannot replace, so it looked in the real one. An older test now counts only the question it is about.
