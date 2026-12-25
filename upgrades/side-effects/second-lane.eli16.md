# A Second Test Machine May Work Beside the First

Every change to our program is tested on a fast computer before it goes in. One change at a time. If many changes wait, the queue only gets shorter as fast as that one computer works, even if a second computer has nothing to do.

Why not just let two work? Because of what happens at the end. A change is tested together with everything that is already in. If another change goes in while the test is running, the test has not seen it, and the result may have to be thrown away. The second computer is slower. If it finished in the middle of a test on the fast one, the fast one's work would be lost, and we would be slower than before.

So the second computer follows three rules. It only takes a change that touches different files than the one being tested and than the next two in the queue. When it is finished, it waits. Only when the fast computer has finished a change, and before it begins the next one, does the second computer's change go in. The next test on the fast one then covers both. And at any time at most one such pair may be in that no test has seen together, just as today.

If fewer than two changes would be left waiting, the second computer takes nothing, because the fast one would have them done sooner.

All of this is switched off. It starts only when somebody names the second computer in the settings, and it ends as soon as the name is removed.
