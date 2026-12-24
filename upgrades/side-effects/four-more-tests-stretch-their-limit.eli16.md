# Four alarm clocks that rang too early

Some of our tests start a small program and wait for its answer. To avoid waiting forever they have an alarm clock: no answer within ten seconds means the test failed.

On a quiet machine the answer comes in less than a second. When we check everything at once, the machine is very busy, and the same answer can take longer than ten seconds. Then the alarm rings although nothing is broken.

That happened five times on one day. One test failed twice in a row, so the whole check of our main version was called red and had to run again.

We already have a better alarm clock. It gives up to three times as much time, and never less than before. Seven tests got it a day earlier. These four were forgotten, and now they get it too.

If a program really hangs, the test still fails. It only takes a little longer to say so.
