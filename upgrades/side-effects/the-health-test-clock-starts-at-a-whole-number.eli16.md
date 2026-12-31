# The clock of a health test starts at a whole number

The health page of an agent looks at its jobs every five seconds. If some jobs answer too slowly, the next look begins with the job that was left out. A test checks this. So that the computer it runs on cannot disturb it, the test uses its own clock: it stops the time and moves it on by exactly five seconds.

That clock began at the time the test program had been running, for example 6444.71201 milliseconds. Computers round such numbers. Five seconds later minus the start then sometimes gives not 5,000 but a tiny bit less, and the page waits for at least 5,000. So the next look never came, and the test failed although nothing was broken. Whether it happened depended only on the moment at which the test began.

Now the clock begins at 1,000, a whole number. There the sum is exact every time.

Nothing changes in the health page, and the test checks the same as before.