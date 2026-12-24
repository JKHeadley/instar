# Three tests that were too strict with a busy computer

**Change class:** no-behaviour-change — tests only: three test files stop failing when a busy machine starts a program slowly; no product file is changed

These three changes repair one test each. All three tests failed now and then although nothing was wrong with the product, because a busy computer started a small program slowly. They share no file and are tested together.

## The watchdog progress test waits until its pipe has a reader

One of our tests checks that a certain helper program refuses to run when the program that started it is already gone. To set this up, the test starts a small shell, lets it wait at a pipe, and gives the start signal through that pipe.

The test looked whether the shell had lost its parent and gave the signal at once. On a quiet computer the shell is always listening by that moment. On a very busy one it sometimes is not yet, and the signal failed. The test was red although nothing was wrong. That happened three times in four days, and each time the whole file ran three more times.

Now the test asks again for up to five seconds until the shell is listening. If the shell is really gone, the test still fails and says so.

What the test checks has not changed. We did not make any other time limit longer, because the time was never the problem: the test only started too early.

## The fake Codex of one case answers the version question

One of our test files checks how we talk to the Codex program. It must not use the real one, so it writes small fake programs and starts those instead.

Before we give Codex any work, we ask it for its version number. The real program answers at once. The fake program of one case did not know that question. It took it for the real work and went through its long loop of short waits, about eleven seconds on a quiet computer. Only then did the actual test begin.

The case has twenty seconds in all. On a busy computer the useless loop used up nearly everything, and the case failed twice within a day although nothing was wrong with the product. Each time our tests had to be repeated.

Now the fake program answers the question at once, just like the real one. The case takes under a second instead of eleven. What it checks has not changed, and no time limit became longer.

## The held-lock case allows a slow start and asks for a real refusal

One of our tests checks a small safety program. If something else is holding its lock, the program must say no at once instead of waiting. The test holds the lock for fifteen seconds and measures how fast the answer comes.

The limit was two seconds. But that time also includes starting the program, and on a very busy computer the start alone can take that long. This morning the answer was right but came after two and a half seconds, so the test was red although nothing was wrong.

The limit is now five seconds. That is still far below fifteen, so a program that really waited for the lock would still be caught.

While reading the test we found a gap: if the program had hung and been cut off, the test would have taken that for a no. Now it asks for a real refusal.
