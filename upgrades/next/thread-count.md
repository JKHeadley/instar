# A test counts only the threads of its own case

## What Changed

One case closes its reader, and the thread behind it needs a moment to end. The next case has begun by then. The late end is counted for the case that is over, and the running case still sees exactly its own one.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A test about the thread that reads the settings counts how many threads have ended. The count was shared by all its cases. A thread of the case before could end a little late and was then counted in the next case. That case waits for exactly one, saw two and failed, although the program was right. Each time this happens, the run has to be repeated. The fault was brought about on purpose: the end of the first thread is held back until the thread of the next case has ended. With this delay the old file fails in exactly the case that failed by chance, with the same words; the repaired file passes all its cases. The old file with the late end brought about fails in 1 of its 8 cases, the one that failed by chance. The repaired file with the same delay passes all 8, on Linux. Thirty copies of the repaired file, run together on a Mac with the main line of that night, pass: 240 cases, none failed, none left out. The version that is sealed was run on Linux with 8 of the 9 test files of its list: 83 cases, none failed. The ninth, which checks that every test that reads a whole folder is on a list, was added last and runs before this change goes out. Types of the whole program are green. The delay in the proof is invented; it stands in a trial version and not in the change.
