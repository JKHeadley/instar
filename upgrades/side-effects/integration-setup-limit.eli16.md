# Time to set the table

Before a test begins, it often sets things up: it starts a small server or opens a few stores. Then the test itself runs.

The test had two minutes. Setting up had only ten seconds, and nobody had chosen that number. It was simply what the test program uses when you say nothing. On a quiet machine ten seconds are plenty. On a busy one they are sometimes not enough. Then the test fails before it has begun, although nothing is wrong with the change.

On 23 December this cost a whole test run on a rented server. The large end-to-end tests had the same trouble a week before, and since then they have had a minute.

Now the integration tests have a minute too. If something is really stuck, it still fails, only later.

The small unit tests keep their ten seconds. In our records since the end of November not one of them failed for that reason, so there is nothing to repair.
