# Two tests that stumbled over their own start

**The urgent one.** One test updates an old installation to today's version and reads everything the program says. The program tells the news of every version since the old one, and with each version that gets longer. Today it became longer than the test was willing to read, so the test stopped the program and reported a fault. From then on every full run would have failed, whatever the change was. The test now reads up to 64 times as much, like the product itself.

**The other one.**

One of our tests checks that windows of finished jobs are cleared away. For that it starts small programs of its own. On a busy machine two of those starts went wrong, three times in three days. Each time the test passed on its second try, so nothing was lost. But a second stumble within a day makes a whole check of main worthless, and that costs about 45 minutes.

**The first start:** macOS looks at every new program file before it runs for the first time, and it looks at one file at a time. When many tests bring new files at once, there is a queue. Our program waited five seconds, got no answer and took a finished job for a running one. The test now uses a program file the machine has already looked at. A helper for this landed earlier today.

**The second start:** the test opened a window and then told it, in a second step, to stay open after its program ends. Once the window was gone before the second step. Why is not known. Now both are said in one step, so nothing can happen in between.

What the test checks stays exactly the same. No time limit was made longer.
