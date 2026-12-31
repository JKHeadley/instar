- **Harm:** a test about the thread that reads the settings counts how many threads have ended. The count was shared by all its cases. A thread of the case before could end a little late and was then counted in the next case. That case waits for exactly one, saw two and failed, although the program was right. Each time this happens, the run has to be repeated.
- **Smallest change:** each case gets a counter of its own, and a thread counts for the case that started it. No waiting time is added, and no expectation is loosened.
- **Left out on purpose:** The program is not touched.

# Side-Effects Review — Group: a test counts only the threads of its own case

**Version / slug:** `group-thread-count`

**Change class:** no-behaviour-change — only a test file changes

## Composition

The single member is upgrades/side-effects/thread-count.md, with its plain record upgrades/side-effects/thread-count.eli16.md and its release fragment upgrades/next/thread-count.md.

## Summary of the change

The cases of the settings reader test shared one counter of ended threads. A thread of the case before that ended late made the next case fail by chance. Each case now has its own counter. Tier 1.

## Decision-point inventory

*(none)* — only a test changes.

## A thread that ends late

One case closes its reader, and the thread behind it needs a moment to end. The next case has begun by then. The late end is counted for the case that is over, and the running case still sees exactly its own one.

## 1. Over-block

None. No program changes.

## 2. Under-block

None known. The number of threads is still checked exactly in every case.

## 3. Level-of-abstraction fit

In the test file, where the counting is done.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

None. The other cases of the file use the same counter in the same way.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — only a test changes

## 7. Multi-machine posture

Not applicable: no program and no stored state changes.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: no findings. After it, one sentence was made more exact: the old test fails with the forced delay, without the words "every time".

## Conclusion

The test fails only when the program is wrong.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Only a test changes. No registered class names this fault.

## Evidence pointers

tests/unit/telegram-origin/config-reader.test.ts.

## Seen before

- **Searched:** the other places in this file that set or read one of the two counters.
- **Found:** all cases about the thread that ends share the same weakness, so the repair is in the counting and not in one case.
- **Differs:** no wait for the old thread was added; a late end does no harm any more.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-31 by a session that did not write it. It asked for no change.
