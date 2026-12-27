# A finished test run is no longer thrown away because of an unrelated change

Before a change goes live, it is tested as a whole, on top of the newest version of the project. That takes about twenty minutes. If another change goes live in the meantime, the test was made on a version that is no longer the newest one. Until now the run was then stopped or its finished result thrown away, and the test started again from the beginning.

Between 19 and 21 December that happened to every run on the second test machine that met such a moment: 16 runs, a little over two hours of testing. In 15 of the 16 the two changes had not touched a single file in common.

Now a run is kept when the two changes have no file in common and neither of them touches anything that all tests depend on, such as test tools, scripts or the list of packages. Its result then counts.

## What could go wrong

Two changes can sit in separate files and still break each other. That is why only one such untested pairing may be live at a time, unless a higher number is set (at most five). The number can be changed back at once, without installing anything. The next full test runs on a version that already contains the pairing. It tests the two together, but like any test it can miss a fault. Until a complete test has passed over the pairings that are live, every further run follows the old, strict rule. A list shows which changes are still waiting for that test, so that a program that installs new versions can wait too. A change leaves the list when it has been tested, or when it did not go live after all.

Two changes that both add to the same collecting place, such as the update program or a list over the whole code, are also tested again, even when they touch different files there.

## What does not change

If the lists of files cannot be read, or are too long to be sure of, the old rule applies. A failed test still never goes live. In three days of records this would have kept 7 of the 16 lost runs, not all of them. The test line's own program is treated as an ordinary file, because a test run is carried out by the installed copy, not by the one in the change under test.
