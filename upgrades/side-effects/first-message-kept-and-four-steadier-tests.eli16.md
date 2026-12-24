# A first message is kept, and four tests are steadier

**Change class:** correction — corrects: observed: on 2026-12-24 at 09:59 the first message to a new session on a second machine was refused because a one-time question of Claude Code was open for a moment, and it was never delivered — surface: the first message of a new session; tests: two test files read the inbox every two seconds, and two write their stand-in scripts through the existing helper

These three changes share no file and are tested together. A new session can open with a question of its own. The agent rightly types nothing then, but it put the first message aside until the next restart of the server, even when the question was gone a moment later. It now looks twice a second for up to one minute and types the message once the input line is free. Nothing is ever typed into a question.

The other two changes concern tests only. Two tests wait 30 seconds for an inbox that was read only once a minute; one failed look was enough to turn them red. In these tests the agent now looks every two seconds; in real use it stays at once a minute. Two more tests put a small script between our program and a real tool. A Mac checks every new program file before its first start, and that can take long on a busy machine. They now use a script that has been checked already.

## A first message waits out a question

Change class: correction — corrects: observed: on 2026-12-24 at 09:59 the first message to a new session on a second machine was refused because a one-time question of Claude Code was open for a moment, and it was never delivered — surface: the first message of a new session

When you write to your agent, it sometimes has to open a new session first, a bit like starting a program before you can type in it. The agent waits until the input line is there and then types your message for you.

Now and then the program greets you with a question of its own when it starts, for example whether it may change a setting. Typing at that moment would be a mistake, because pressing Enter would answer the question. So the agent did the careful thing and typed nothing.

What it did next was wrong. It put your message aside until the next restart of the whole server, which can be hours away. On 24 December this happened during a rehearsal. The question was gone moments later, the input line was free, and the message was still never delivered.

The agent now keeps looking, twice a second, for up to one minute. As soon as the question is gone and the input line shows, it types your message, once. If the question stays open, it types nothing and puts the message aside as before, and the report about it is still made.

Nothing is ever typed into a question. To undo the change, revert it; nothing is stored differently.

## Two more tests use the shared stand-in script

Two of our tests put a small script between our program and a real tool. One stands in for git and hangs on purpose, to see whether our program ends it. The other passes every call on to tmux, the tool that holds our work sessions.

A Mac checks every new program file once before its first start, one after the other. On our busy test machine a fresh script can wait for that. In the first test the stand-in never got going, so there was nothing to end. In the second our program gave up after five seconds and believed the session was gone. Both tests turned red, and both were green when run again.

The two files now use the helper we have since 23 December. It hands out a script that has been checked already. What the tests check stays the same. That the check was the reason is likely, but we did not see it at those moments.

## Two inbox tests read every two seconds

Our agent collects feedback from an inbox. It looks into the inbox once a minute. If a look fails, that is no problem: it looks again a minute later.

Two of our tests put a few reports into such an inbox and wait 30 seconds for them to be collected. On 19 December the very first look failed. The next one would have come after 60 seconds, but the tests had given up by then and turned red. Run again, they were green.

In these two tests the agent now looks every two seconds. One failed look is made up for at once. If the inbox really cannot be read, the tests still turn red after 30 seconds. The tests do not get slower by this, because they stop waiting as soon as the reports are there. In real use it stays at once a minute. Why a call inside one machine fails now and then, we do not know yet.
