# Three tests that needed second tries

Some of our tests failed now and then on a very busy computer and passed when they ran again. This change looks at three of them.

For one we know the likely cause. The test gave a small program half a second to write down a number, and then checked that the program is stopped in time even while the test itself stands still. On a slow computer the program was stopped before it had written the number. It now gets three seconds, and the test says clearly if that is not enough.

For the other two we do not know the cause yet, because the message was cut off in the middle. We did not guess, because a longer time limit on a guess could hide a real fault. They now print the whole reason, so the next failure tells us what happened.

Nothing in the product changes.
