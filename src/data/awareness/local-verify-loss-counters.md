---
title: Test-line loss counters
---
When someone asks how much time or how many passes the test line lost today, read `GET /local-verify/losses?day=YYYY-MM-DD`. The day defaults to today in Pacific time, and the route answers from this machine's Local Verify log. It returns four counters:

- `a1`: minutes from each faster-machine result to its next admission, with `lastMinutes`.
- `a3`: main-line checks, split into those owed by the timer and those caused by an audits change.
- `a4`: passes not merged within 10 minutes, with their pull request numbers.
- `a5`: passes repeated because main moved.

If `coverage.complete` is false, the log no longer reaches the start of that day: quote the count as partial. Whether a main check was planned is not in the log.
