# Late is not broken

Some of our tests start a small program and wait a fixed time for its answer. If the answer does not come in time, the test says "broken".

On a very busy computer the answer sometimes comes late although nothing is broken. In the night of 24 December this happened to a script that normally needs a moment and is given ten seconds. It was late three times, once even when it was tried again alone. So the whole check, almost an hour long, counted as failed and had to be done again.

A second test had the same trouble in the same hour. Its script was stopped in the middle of its work, and what it left behind made three more tests fail. A third had it on 20 December. And when the whole check was done again, two more were late; both share one line that sets the time.

There is already a helper for this. It looks at how busy the computer is and gives up to three times as long, never less than before. These tests now use it.

A program that really hangs is still caught, a little later.
