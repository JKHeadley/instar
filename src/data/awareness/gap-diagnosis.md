---
title: Diagnosing a pause
---
When the server pauses, check its log for synchronous Git or tmux work that overlapped the gap. That timing leaves the sleep and wake decision unchanged. Set `monitoring.blockingDiagnosis` to false to stop collecting it.
