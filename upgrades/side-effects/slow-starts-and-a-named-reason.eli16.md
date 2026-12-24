# Two tests with more time, and one that explains itself

**Change class:** no-behaviour-change — tests only: longer time limits in two test files, and one assertion in a third prints the reason that the run row already holds; no product file is changed

These two changes touch three test files and nothing else. The first gives two tests more time on a busy computer. The second makes one test show the reason when a job does not start. They share no file and are tested together.

## Two tests give a slow start more time

Some of our tests start a small program and wait a fixed time for it. If it does not answer in time, the test says "broken".

On a very busy computer the program sometimes answers late although nothing is broken. In the night of 24 December this happened to two of our test files in the same check. That check takes most of an hour, counted as failed and had to be done again.

The first test sends a message through a small script and lets the sending fail on purpose. It checks that the message is kept for later. It had thirty seconds. The second starts a stand-in for a coding session, types a message into it and checks that the message is counted as answered. It had fifteen seconds for each of two steps.

Both now have three times as long. Nothing else in them changes, and what they check stays the same.

A script or a session that really hangs still fails the test, a little later.

## A test says why a job was not started

One of our tests starts the real program, asks it to run a small job, and then reads the record the program writes about it. The record says which kind of session ran the job.

In the night of 24 December this field was empty. The test failed with a line that says only that something was expected and nothing was there. A check of most of an hour counted as failed, and nobody could tell what had gone wrong.

But the program had probably told us. When it cannot start a job, it also writes a record, leaves that field empty and puts the reason into another field. The test held that record in its hands and did not show it.

Now it does. If this happens again, the first line of the failure shows what the program wrote there. If the field is empty, the line says so too, and the cause is a different one.

This does not repair the failure itself, because we do not know its cause yet. It makes sure that the next one can be understood. What the test accepts and refuses stays exactly the same.
