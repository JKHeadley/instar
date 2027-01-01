# A test with real programs runs on the real clock

Before our browser tests begin, a small warm-up starts a browser once and closes it again. If a part of that browser stays behind, the warm-up waits two seconds, ends it and removes its folder.

One test checks this with two real programs: one that has to be ended, and one beside it that has to stay. But the test did not use the real clock. It moved a clock of its own forward by hand, so that it did not have to wait. That works as long as everything in the test is made up. Here the program and the folder were real. The test clock ran through its five seconds almost at once, and when the real work was not finished by then, the test gave up.

That happened on 1 January 2027 on a computer at GitHub. We do not know whether the end of the program or the removal of the folder was the slower part. Both have the same reason and the same repair.

Now this one test uses the real clock. It takes about two seconds longer. Everything it compares is the same as before, and nothing changes in the program itself.