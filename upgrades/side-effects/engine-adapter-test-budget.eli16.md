# The test asks what, not how fast

Before some engines may run a command, a small program asks our guard: is this allowed? If the guard does not answer within ten seconds, the program says no, to be safe. That is right in real use and stays so.

One of our tests checks what the guard decides: this command yes, that command no. It used the same ten seconds. On a very busy computer the guard was sometimes late. The program then said "no, I ran out of time", and the test, which expected another answer, counted that as a fault.

This happened in the night of 24 December. Once the message proves it, once it is very likely, and once the message was not kept.

The test now gives the guard thirty seconds. So it checks only what it is meant to check. One case is there to test the ten seconds themselves, and that case still uses the real program with the real limit.

Nothing that is installed changes.
