# A test that asked too early

One of our tests starts a small job and waits for a certain line in its record. Four times in two days the line did not come, and twice a whole test run was lost with it.

The reason lies before the job starts. Our scheduler first asks the program which version it is and waits two seconds for the answer. If there is none, it plays safe and starts the job in the ordinary way, without that line. That is right in real life. But the test's program is a brand-new file, and macOS looks at every new file before it runs for the first time. On a busy machine that takes longer than two seconds. So the answer came too late, and the test waited for a line that could never come.

Earlier we gave this test more time. That did not help, because waiting longer does not bring the line back.

Now the test starts its little program once before it begins. macOS has its look then, and the question is answered at once. What the test checks stays the same.
