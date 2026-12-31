---
title: Diagnosing a pause
---
Every server records measured Git and tmux waits by default. After a pause, check `[blocking] gap diagnosis` in the server log. A small total rules out those calls as a full explanation. A large overlap alone cannot prove the cause. Compare the separate freeze report for other work. Set `monitoring.blockingDiagnosis` to `false` and restart to stop recording these waits.
