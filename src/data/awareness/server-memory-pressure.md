---
title: Sustained server memory use
---
When resource sampling is enabled, check `GET /health/degradations` for `ResourceSampler.serverMemory`. Two consecutive readings above the lower of 8 GiB and one third of physical memory open one internal finding. A reading at or below the limit closes it. Ten consecutive readings above the lower of 12 GiB and half of physical memory can request a planned server restart under a live supervisor, at most once in 24 hours. The same health route shows whether the sampler asked for a restart or what held it in `ResourceSampler.memoryRestart`. Healthy sessions keep running. A newer version alone only holds the restart when automatic installation is on.
