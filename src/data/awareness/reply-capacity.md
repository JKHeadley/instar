---
title: Capacity for replies
---
When background jobs fill the host, check the interactive and background counts at `GET /spawn-limiter`. By default each lane reserves two slots within the same limit, reduced on small hosts. Set `intelligence.spawnCap.interactivePriority.enabled` to false to share all slots.
