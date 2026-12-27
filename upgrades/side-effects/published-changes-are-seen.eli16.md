# The daily check sees published changes, and the weekly forecast no longer mixes two weeks

**Change class:** correction — corrects: observed: on 27 December 2026 all four requests that name a pull request read its state as unknown; on 27 December 2026 weekly forecasts were far too low after an early reset, some below zero; on 27 December 2026 one test case was red in the code host's full run of main although main was healthy — surface: the daily check of what the owner asked for reads whether a change is in the published version, and says when it could not and the forecast of how much of a week will be used counts only the present week and one test file

These three small changes share no file and are tested together.

The agent checks every day whether what you asked for is done. It was meant to look whether a change is in the published version, but nobody had connected that. Now it can look, and it says so when it could not.

After an early reset the weekly forecast mixed two weeks and could fall below zero. Now it looks only at the present week, and for some hours it may say that there are not enough readings yet.

One of our own tests failed on machines without Claude Code. Now its example names a program that is always there.

To undo all three, revert the change.

## The daily check sees when a change is published

The agent keeps a record of what its owner asked for, and checks every day whether it was done. Some of that work is a change to the program. Then the best proof is simple: is the change in the version that was published?

The check was built to look that up. But nobody connected it. It is like a clerk who knows how to use the telephone, sitting at a desk without one. Whenever it met a change, it wrote "unknown". So nothing was ever closed that way, and nobody noticed, because the clerk did not say that the telephone was missing.

Now the server gives the check the reader it already uses elsewhere. If it still cannot read, it writes "could not check: releases" in its result.

A change can be live and still not be all the owner asked for. So the judge gets one more rule: the change closes the request only if its title plainly covers everything that was asked. If it covers a part, if it repairs one case of a whole kind of failure, or if there is doubt, the request stays open.

If the reader fails for a while, every request stays as it was. And if the owner said "still not right", the first answer of the reader does not count as a change: the request stays open until something really changes. Closing a request sends nobody a message.

To undo the change, revert it.

## The weekly forecast never mixes two weeks

An account has a certain amount of use for each week. The program notes now and then how much is gone, and from these notes it guesses how much will be gone at the end of the week.

Sometimes a week begins anew early. Then the used part drops to zero. The program knew that this can happen: when the end of the week moved far, it began a new line. But this time the end had moved by only a day. The program did not notice the new week and drew one line through the notes of both. The line went down, and the guess for the end of the week was below zero, which makes no sense.

Now it looks at when the present week began and leaves out every older note. And if the notes ever go down inside one week, for example after a correction, it does not make a guess from that.

For some hours after an early beginning there are too few notes for a guess. Then the program says that there are not enough readings to tell. That is better than a wrong number.

To undo the change, revert it.

## A test names a program that is always there

The agent has a test about an old list of screen phrases. One of its cases loads a complete example configuration and looks at what comes out.

Loading a configuration also looks for the Claude Code program. If it is not installed, loading stops with a clear message. For a person that is right: without the program the agent could not work.

The test did not say which program to use, so it depended on the machine it ran on. Our own machines have Claude Code, and there the test passed. The code host, which also runs all tests of the main version, does not have it. There the case failed on 27 December, although nothing was wrong with the main version.

A failure there is taken seriously: it started a second complete check on one of our own machines, which keeps that machine busy for more than half an hour.

Now the example configuration names a program that is there on every machine that can run the tests at all: the one that runs them. It is only named and never started. The case checks the same thing as before, and it gives the same answer everywhere. The agent itself does not change.
