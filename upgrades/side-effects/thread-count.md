# A test counts only the threads of its own case: side effects

**Change class:** no-behaviour-change — only a test file changes

Tier 1. No runtime file changes. Test file: tests/unit/telegram-origin/config-reader.test.ts.

- **Harm removed.** A test about the thread that reads the settings counts how many threads have ended. The count was shared by all its cases. A thread of the case before could end a little late and was then counted in the next case. That case waits for exactly one, saw two and failed, although the program was right. Each time this happens, the run has to be repeated.
- **Smallest change.** Each case gets a counter of its own, and a thread counts for the case that started it. No waiting time is added, and no expectation is loosened.
- **Left out on purpose.** The program is not touched.
- **In both cases.** One case closes its reader, and the thread behind it needs a moment to end. The next case has begun by then. The late end is counted for the case that is over, and the running case still sees exactly its own one.
- **Over-block.** None. No program changes.
- **Under-block.** None known. The number of threads is still checked exactly in every case.
- **Layer and authority.** In the test file, where the counting is done. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** None. The other cases of the file use the same counter in the same way.
- **Multi-machine posture.** Not applicable: no program and no stored state changes.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: no findings. After it, one sentence was made more exact: the old test fails with the forced delay, without the words "every time".

## Seen before

- **Searched:** the other places in this file that set or read one of the two counters.
- **Found:** all cases about the thread that ends share the same weakness, so the repair is in the counting and not in one case.
- **Differs:** no wait for the old thread was added; a late end does no harm any more.
