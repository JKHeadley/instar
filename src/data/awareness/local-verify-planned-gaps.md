---
title: Planned gaps on test machines
---
A planned gap is a booked window on one test machine when Local Verify starts no new check, so a booked job (a fixture window, an archive recheck) gets the machine on time. Shortly before the window (the drain) only a check expected to finish before it starts is admitted; during the window none is; a `main` check still runs unless the gap was approved to hold main. A gap ends by itself at its end time or earlier when released, and it counts only when its booking message was delivered from the configured booking session, opens with the line `BOOK <gap id>`, and names the gap's exact id, machine and times (a gap counts only on the machine where the Local Verify coordinator runs, so book there). To see the gaps, why a check is waiting, or which checks a gap has held back:

```
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/local-verify/planned-gaps
```

The answer lists live, draining and upcoming gaps with their purpose and end time, the rows that do not count and why (`ignored`), the checks held back so far (`heldBack`; `heldBackTruncated: true` means the count may be low, and `heldBackError` set means the list is unknown, not empty), and the gap minutes per machine and day, where more than four hours sets `alarm: true` (reported, never refused). A `recordError` means the gap file cannot be read, so no gap is holding anything until it is fixed. When someone asks "why is my check waiting?" or "is that machine booked?", read this first and give the gap's purpose and end time, so a held check never reads as lost.
