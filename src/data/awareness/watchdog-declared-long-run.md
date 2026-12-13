---
title: Declaring a long-running command
---
Prefix a command you expect to run longer than a few minutes with `INSTAR_LONG_RUN=<minutes>` (for example `INSTAR_LONG_RUN=240 bash watch.sh`) and the session watchdog leaves it alone for that long, honoured up to 6 hours. Past that bound the normal stuck-command rules apply, and anything the command starts later is still judged on its own.
