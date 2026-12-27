# A test that can no longer count is stopped and restarted on the new main

When the main line moves while a change is being tested, and the files under that test are now different from main, the result could never be used to merge. The test line now notices this, keeps the change's place in line, stops the old test, and starts a fresh one on the new main as soon as the old one has finished stopping. If the files did not really change, or it cannot tell, the test keeps running. The owner can also stop one exact running test from the console; it is not restarted by itself, and the change can be asked for again.

A published version can change the version numbers and collect hundreds of upgrade notes while another change is being tested. The verifier keeps that test running if it can account for every release edit. Before using the result it checks that combining the change with the new version would introduce exactly those same edits. If it cannot prove that, it requests another check.

When two changes reach main shortly after each other, two versions are published one after the other. That keeps the test running as well, as long as main has moved by published versions only. Each of them is checked by itself, before the test is kept and again before its result is used. Before 26 December 2026 the second version stopped the test, and it began again.

Sometimes the change that reached main has nothing to do with the one being tested. The two touch none of the same files, and neither touches anything that every test depends on. In that case the running test is kept and its finished result still counts. Nobody has tested the two together yet, so only one such pair may be on main at a time, unless a higher number is set, at most five. The number can be set back to one at once, without installing anything. The next complete test runs on a main that already holds the pair and tests both at once. Like any test it can miss a fault. Once it has passed, the next pair is allowed.

A list shows which changes on main are still waiting for that test, so that a program that installs new versions can wait as well. A change leaves the list once it has been tested, or when it did not reach main after all. If the list cannot be read, it says so instead of looking empty.

Some files collect small additions from many changes, for example the update program or a list over the whole code. Two changes that both add to the same collection are tested again, even when they touch different files of it.
