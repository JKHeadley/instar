---
title: Sustained server memory use
---
When resource sampling is enabled, check `GET /health/degradations` for `ResourceSampler.serverMemory`. Two consecutive readings above the lower of 8 GiB and one third of physical memory open one internal finding. A reading at or below the limit closes it.
