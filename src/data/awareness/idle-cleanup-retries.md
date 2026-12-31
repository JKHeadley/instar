---
title: Repeated cleanup attempts
---
When a session stays open, check the reason in the reap log. The same veto normally waits thirty minutes before another attempt. A changed reason can be checked immediately. Repeated vetoes stay in the agent health record. Set `monitoring.idleKillVetoBackoff.enabled` to false to check every tick.
