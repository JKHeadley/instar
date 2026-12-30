# Tests outlast a short stop of the computer, and every Grok review is counted

**Change class:** correction — corrects: observed: on 30 December 2026 the computer that tests finished changes stood still for about two seconds, and a full run failed although the change was right; the daily count of Grok reviews lost runs when its lock was busy for more than two seconds, and a review started although its slot had been refused; two tests hand texts above 64 KB to a program through a pipe, the way that made another test stand still now and then on a Mac — surface: the shared setup of the tests and the daily limit of the Grok reviewer and two tests of the project

These three small changes share no file and are tested together.

Many tests wait until something is done and give up after one second. When the computer stands still for two seconds, they give up without looking again and report a fault that is none. These waits now last up to fifteen seconds. A right test is not slower, and a wrong one still fails.

The agent counts how often it asks the Grok model each day, so that a daily limit holds. When several reviews ended at the same moment on a busy computer, some were not counted. A finished review now waits longer for its turn to be counted, without holding up the agent. A new review that gets no free place no longer starts anyway.

Two of the project tests hand long texts to a program in a way that was seen to stop by chance in another test. They now read the text from a file, a way that did not stop once in 4,419 measured tries.

To undo all three, revert the change.

## Waits in tests outlast a short stop of the computer

Many of our tests ask the agent to do something and then wait until it is done. They look again every few moments. If nothing has happened after one second, they give up and report a fault.

One second is usually plenty. But a busy computer sometimes stands still for two or three seconds: nothing moves, not the agent and not the test. When it goes on, the test sees that its second is over and gives up at once, without looking one last time. The agent was right, and the test reports a fault anyway.

That happened on 30 December 2026 to a finished change. Its whole test run failed and had to be done again.

From now on these waits last up to fifteen seconds. A test that finds what it waits for goes on at once, exactly as before, so nothing gets slower. A test that never finds it still fails, only some seconds later. Tests that name their own limit keep it.

One new test makes the program really stand still for a moment and checks that the wait looks again afterwards. Nothing changes in the agent.

## Every Grok review is counted, also on a slow computer

The agent can ask another model, Grok, to read a design. So that this does not get out of hand, there is a limit for each day. The agent counts every such reading in a small file.

Two programs must not write into this file at the same moment. So there is a lock: whoever writes holds it, and the others wait.

The waiting was too short. After two seconds a program lost patience and wrote anyway. Then it could happen that it wiped out what the others had just counted. On a busy computer, six readings became two.

Now a program that wants to count a finished reading waits up to ten seconds. While it waits, it sleeps, and the agent goes on answering you. Before, it looked at the clock again and again and did nothing else.

There was a second fault. A new reading has to ask for a free place first. When the lock was busy, the answer was "no", but nobody listened, and the reading began all the same. Now the answer counts: the reading does not start and says why. It can be asked for again at once.

## Two more tests read their long text from a file

Imagine a letter box with a narrow slot. You push a very long letter through it, page by page. Nearly always it works. But once in many hundred times the letter gets stuck halfway. You hold one end, the person inside waits for the other end, and nobody moves.

That happened to one of our tests, and it was repaired: the letter now lies on a table, and the program reads it there.

Two more tests push long letters through the same kind of slot. Theirs have not been stuck yet. But one of them would wait forever if it happened, because nobody told it when to give up.

So we put their letters on the table too. The letters are the same, and the right answers are the same. In more than four thousand tries with the first test, no letter on the table got stuck. That is a good sign, not a promise.

To undo the change, revert it.
