# A Result That Arrives Late From a Helper Machine Still Counts

Before a change to Instar goes in, a computer runs all tests with it. Our fastest test computer does most of that work, and another computer hands it the changes.

Sometimes the fast computer suddenly stops answering. After ten minutes the other computer gives up on it and starts the same test itself. That is right, because nobody knows whether the fast one will come back.

But often it has only lost its internet connection. It does not notice much of that, goes on testing and finishes. Until now its result was thrown away when it came back a few minutes late, and the second test had to run to its end. That was wasted time, and every other change had to wait for it.

Now the other computer still takes over after ten minutes, but it keeps asking once a minute: do you have something for me? If the fast computer comes back with a finished result, that result is checked exactly like any other. Then it counts, whether it is good or bad, and the second test stops. If the second test was finished first, that one counts. There is never more than one result for the same test.

A late result does not count if another change has gone in meanwhile. It was made with an older state of Instar and says nothing about the new one.
