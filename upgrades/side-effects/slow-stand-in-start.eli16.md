# The stand-in that was slow to get up

Some tests need a helper program that is not really there. So the test writes a tiny stand-in, a few lines long, and starts it straight away. Then it asks the stand-in a question and waits for the answer.

These two tests waited two seconds. On a quiet machine that is plenty, because the answer comes in a fraction of a second. But on the big test machine many tests run side by side, and a program that has just been written can take much longer to start. On 23 December it took too long. Three cases failed, and a whole check of 21 minutes was lost, although nothing was wrong with the change being checked.

Now the first test waits up to ten seconds. The second test had a clock running for a whole round of work, and starting the stand-in used it up before the interesting part began. That clock is switched off in this one test, and the part that is really being tested has its own.

Both tests still check the same thing: a session that does not answer in time is left alone and not thrown away.
