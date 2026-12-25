# Three chance failures of test jobs less

**Change class:** no-behaviour-change — test jobs and test preparation only: a repeated download, a free port for the Windows check and one download switched off

These three changes share no file and are tested together. None of them changes the program that people install.

Some tests need a small language model, which GitHub's machines fetch anew each time. Twice the server was busy, and because we asked only once, the whole job ended before its first test. Now the preparation asks up to three more times, with short waits, and only when the server says it is busy.

GitHub also starts our Windows helper and asks it one harmless question. That failed four times although the helper was fine: three times nothing listened, probably because the port was picked by chance, and once the first answer came too late. Now Windows names a free port, a late answer is asked for again, and a failure says whether the helper still runs.

One more check fetched files for graphics cards that it never uses, and once that download failed. The package's own switch now leaves them out, as in our main checks.

There is nothing to set.

## The model download asks again when its host is busy

Some of our tests check how Instar finds things by their meaning. For that they use a small language model. Before the tests start, the model is fetched from a public server and checked against a known fingerprint. Our own machines keep it, but the machines of GitHub are new each time, so there it is fetched again and again.

On 22 December that server said it had too many requests, and on 23 December it did not answer in time. Our preparation had asked only once. So the whole job ended before a single test had run, and our main version was marked as failed, although nothing was wrong with the program.

Now the preparation waits a little and asks again: after 5 seconds, then after 15, then after 45. It does so only for these two kinds of answer. If a file is really missing or has the wrong fingerprint, it still stops at once. It also keeps the time limit it always had.

If the server stays busy, the job fails as before and says why. Nothing in the product changes.

## The Windows package check gets a free port and a second answer

Instar can show and control the screen of a Windows computer. For that a small helper program runs on it. Whenever a change is proposed, GitHub builds this helper on a real Windows machine, starts it and asks it one harmless question to see that it answers.

Between 21 and 24 December this check failed four times although nobody had changed the helper. Three times nothing was listening at all. The check had picked the helper's port, its door number so to speak, by chance. Windows keeps some of these numbers for itself, and a program that gets one of them cannot open its door. That is the likely reason; the old message did not tell us for certain. Once the helper did listen, but its first answer came a little too late, and the check did not ask again.

Now Windows itself names a number that is free. If the first answer is late, the check asks again, up to five times in all. And if it still fails, the message says whether the helper is still running or has ended, so that we know the cause the next time.

The helper that people install does not change.

## The UX job leaves the graphics card files out

When someone proposes a change to Instar, GitHub runs several checks on it. One of them starts a real exchange of messages between agents and looks whether a person would see the right things. Before it can start, it has to install the packages that Instar needs.

One of these packages can use a graphics card. On Linux its installer fetches extra files for that from another server. GitHub's machines have no such card and the check does not need one, so the files are fetched and never used.

On 24 December that server did not answer, and the check ended before it had looked at anything. The same had already happened six times in our main group of checks. We are switching the download off there, but that repair missed this check, because it installs its packages with a different tool.

This change sets the same switch here. A small test makes sure that it stays. The part for the ordinary processor comes with the package itself.

The published program does not change, and neither do our own machines.
