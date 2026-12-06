# A failed test run always says why it failed

Before a change joins the main code, the agent's test machines run the whole test suite on it. When a test file fails, the machine writes down which file failed and why. That note is how people find out what went wrong.

On 5 December, one test file failed on the main code, and the note said nothing: the "why" was blank. The machine had also already thrown away the full test report it read the failure from. So no one could tell what happened, and rerunning the test 13 times on two other machines never failed again.

This change fixes both parts:
- **The note is never blank.** If a file fails without any test inside it failing, and the test tool gives no reason, the note now says so plainly. It gives the file's status and how its tests ended, for example "2 passed, 1 skipped". If the test tool did give a reason anywhere, that reason is used instead.
- **The full report is kept.** When a run fails, the machine now keeps a copy of the full test reports next to the failed run it already saves. The copy is size-limited, private to that machine, and removed when that saved run is cleaned up.

Nothing about which runs pass or fail changes. The next time a test fails this way, the reason will be there to read.
