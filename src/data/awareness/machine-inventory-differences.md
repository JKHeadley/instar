---
title: Differences between computer and browser account lists
---
This works only where `monitoring.machineCoherence.enabled` in `GET /guards` is on and live; it is off by default. Without it, an empty list says nothing about differences. Where it is live, the elected computer records differences in `GET /health/degradations` on the first readable comparison each UTC day. Only computers eligible to lead compare browser accounts, and a listing does not prove a working sign-in. To match a label locally, take the first 16 hexadecimal digits of SHA-256 over the UTF-8 bytes of `JSON.stringify([service.toLowerCase(), identity])` for each account in your own browser registry and compare them with the label suffix.
