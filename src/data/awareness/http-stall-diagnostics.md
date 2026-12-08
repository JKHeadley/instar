---
title: HTTP stall diagnostics
---
After a server stops answering and recovers, get recent request starts on that machine with `curl -H "Authorization: Bearer $AUTH" "http://localhost:{{port}}/health?requestStarts=1"`. Add an entry's monotonic offset to the process time origin to match the sampler's wall time. The trace retains 128 starts for selected routes and resets at server restart. Match the timing to a capture before attributing a stall to a route.
