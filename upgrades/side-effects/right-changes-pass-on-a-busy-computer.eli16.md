# Tests keep their port, and a short stop of the computer turns none of them red

**Change class:** no-behaviour-change — tests only, no product code

These two small changes share no file and are tested together.

Some tests close a port and open the same one again, to check that the agent is reachable after a restart. In between, the computer could give the port to another test, and the first one reported a fault that was none. These nine test files now choose a port that the computer does not give away by itself.

Many tests look at the clock. When the computer stands still for two seconds, they say that the agent was too slow, although it did nothing wrong. Every test was run with such a stop, and those that reported a fault that was none are repaired. Real faults are still found.

To undo both, revert the change.

## A port that is opened again belongs to its test

A program that wants to be reached by others opens a port, a bit like a numbered door. Our tests open thousands of such doors. Mostly they say to the computer: give me any door that is free.

Some tests close their door and open the same one again, to check that the agent is reachable after a restart. But the computer does not know that they are coming back. As soon as the door is closed, it may give the number to the next test that asks. Then the first test stands before a door that somebody else is using, and reports a fault. The agent did nothing wrong.

With few tests this hardly ever happens. When all of them run at the same time, it does. On 30 December 2026 a whole test run failed for that, and it had to be repeated.

Now the nine test files that come back to their door choose a number from a range the computer never gives away by itself. Nobody else gets it in the meantime. And should a door ever be taken after all, two of the tests now say which one, and why.

Nothing changes in the agent, and nothing is checked less than before.

## Tests do not blame the program for a short stop

Before a change to the agent is finished, thousands of small tests check it. Many of them look at the time: is the answer there soon enough, is something still valid, does nothing hang?

Sometimes the computer that runs the tests stands still for two or three seconds. Nothing moves then, not the agent and not the test. When it goes on, the test looks at the clock and says: that took too long. But the agent did nothing wrong. A finished change is sent back, and all the tests have to run again.

In one night that happened to two changes. So we did not wait for the next one. We let every test run while the computer seemed to stand still for a moment, and looked which of them reported a fault that was none.

These tests are repaired now. Some hold their own clock, which does not run on while the computer stands still. Some count only the time in which the computer really worked. Others give a little more time, but still less than a real fault would take.

Nothing changes in the agent. A program that hangs is still found.
