---
title: A machine that only watches reports a lost leader
---
When `multiMachine.takeoverReadyPool.survivorReport.enabled` is true on a machine that does not read Telegram, that machine writes one message in the lifeline topic when the leading machine has not answered it for five minutes, and one more when somebody leads again. It decides and changes nothing. It is off unless set.
