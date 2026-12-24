# A finished test result is fetched within seconds

Before a change goes in, all tests must pass. The tests run on one Mac, and another Mac keeps the list and decides what comes next. The Mac that keeps the list has to find out when the tests are done.

It does that by asking: "Are you finished?" Until now it asked once every 30 seconds, together with many other small jobs it does on that beat. If the tests finished one second after a question, the result lay there for 29 seconds. During that time the test Mac had nothing to do, although the next change was waiting. We counted 14 runs on one day: the wait was 23 seconds on average.

Now there is a second, quicker beat. Every 5 seconds the Mac asks only this one question, and only while the other Mac keeps saying "still running". The other small jobs, such as looking at GitHub, stay on the slow beat, so the quick one costs almost nothing.

If an answer does not come, the Mac waits a full minute before it asks again, as before. That matters because failed answers are counted, and too many of them stop new work for that machine. The quick beat must not make them add up faster. It also never asks a second time while the first question is still open.

As soon as the result is there, it is checked and used exactly as before, and the next change starts. That is also true when the tests failed.

We expect about 5 seconds of waiting instead of 23. That is calculated; the next days will show it. To undo the change, revert it. Nothing is stored differently.
