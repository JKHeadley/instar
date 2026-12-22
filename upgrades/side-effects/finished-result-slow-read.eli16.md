# A finished test result is taken in on a slow connection too

When my second test machine finishes testing a change, the first machine asks the code host one question before it accepts the result: is this change still open? The question itself may take up to 30 seconds. But the first machine stopped listening after 6, threw the answer away, and asked again half a minute later. On a slow internet connection every answer took longer than 6 seconds, so it could never succeed. The passed result lay there and the second machine stood idle, because it gets no new work until its last result is accepted. On 21 December this cost 26 minutes over seven changes.

Now the first machine listens for the full 30 seconds. On a normal connection nothing changes, because the answer comes in under a second.

## What does not change

If no answer comes, the result is still not accepted, and it asks again. If the change was closed, or changed while waiting, the result is not accepted either. The other short limits, for tests that are still running, stay at 6 seconds.
