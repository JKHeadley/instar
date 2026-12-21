---
title: Local Verify change-caused failure marks
---
When a pull request's full Local Verify run fails because of its own change (the failure is classed CHANGE-TRIGGERED), the line can mark that exact head so no machine runs it again: the mark is one fixed comment on the pull request, written by the agent's own GitHub account, and new code is the only way past it. The line's lease holder writes it, only for a failure this machine recorded and only on a pull request the agent's own publisher opened; on anyone else's change no comment is written and the answer asks for a hand hold instead. A marked head is refused with `change-caused-failure`. Off unless `monitoring.localVerify.changeCausedMarks` is `true`.

```
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:{{port}}/local-verify/failure-marks -d '{"pr":123,"headSha":"<40-hex head>","classification":"CHANGE-TRIGGERED","failureRef":"<16-hex ref>"}'
```
