---
title: Local Verify rerun of a recorded failure
---
A pull request that failed on the Local Verify line stays failed for that head: asking again answers the recorded failure with its `failureRef` and runs nothing. When two readers have judged the failure unrelated to the change, the line's admission session may ask once for one full rerun of that exact head, naming the failure and both readers. It is spent for good, a refusal for a full queue spends nothing, and a second red closes it for that head. A new head is tested through the normal request.

```
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:{{port}}/local-verify/queue/rerun-failure -d '{"pr":123,"headSha":"<40-hex head>","failureRef":"<16-hex ref>","by":"your-session-name","reason":"why","readers":[{"name":"reader-one","verdict":"unrelated","rationale":"why"},{"name":"reader-two","verdict":"unrelated","rationale":"why"}]}'
```
