# Live Graph Test Retries a Moving Build — Plain-English Overview

> The one-line version: a test that copies the whole built program and gave up whenever another test changed a file mid-copy now copies again, a few times within a minute, and names the file that changed.

## The problem in one breath

One end-to-end test starts a real conversation-graph server from a private copy of the built program, about 10,000 files. Before trusting the copy it checks that nothing changed while it was copying. When several test runs share a machine, another run sometimes rewrites a file during those seconds, and the test failed: 11 times in one week, plus 2 outright failures. The message never said which file changed.

## What already exists

- **The private copy and its check**: copies the package, then proves names, sizes and times did not move and the key modules match by content. This check is unchanged.

## What this adds

If the check finds the build moved, the copy is thrown away and a fresh one is made, up to 4 tries within 60 seconds, with short waits between. The failure message now names the first file that changed. Any other failure still stops the test at once.

## The safeguards

- Every try is held to exactly the same check; no weaker copy is ever accepted.
- The 60-second limit keeps the last copy, the clean-up and the server start inside the test's 3-minute start-up wait.
- A failed copy's folder is removed before the next try; a unit test proves it.
