---
title: Local Verify cancel of one running test
---
The owner can stop one exact running pull-request test on the Local Verify line from the console session; the server credential alone is refused. Read the run's `attemptRef` from `GET /local-verify` under `inFlight.attemptRef`, then send it with the pull request number, a `by` label and a reason. A stopped test is not run again by itself; ask for the change again when it should be tested. Merge holds on GitHub are untouched.

```
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/local-verify
curl -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-Operator-Session: $OWNER_SESSION" -H 'Content-Type: application/json' http://localhost:{{port}}/local-verify/queue/cancel-run -d '{"pr":123,"attemptRef":"0123456789abcdef","by":"your-session-name","reason":"why"}'
```

Separately, when main moves under a running pull-request test and the files under test differ from the new main, the line stops that test and restarts it on the new main in the same place in line; you do not need to cancel those by hand.
