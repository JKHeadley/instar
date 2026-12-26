# Main Is Checked Once a Day at Night

Before a change goes into our program, a fast computer runs all tests on it. That takes about ten minutes. A second computer then runs all tests again on the finished program, just to be sure that the fast computer does its work properly.

Until now the second computer did this every four hours. Each time it was completely busy for half an hour or more. But it is also the computer on which we build new things and which answers messages. So people had to wait. In about 225 of these runs since 11 December it did not find a single real fault.

Now it does this once a day, at night, from two o'clock on. If the computer is busy or switched off at two, the test is not lost: it is still due and starts as soon as there is room. If no such test has succeeded for 30 hours, the program says so and lets no more changes in until it is done.

What could go wrong? If the fast computer were broken and said "all good" without testing properly, we would notice it up to a day later than now. Before, it was up to six hours. We accept that, because the program already checks after every run that each test file was really tested. If the nightly test finds a fault, new changes wait and the test is repeated at once, as today. If the repeat is good, they go on.
