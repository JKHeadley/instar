---
title: A shared machine keeps testing while busy
---
A Local Verify peer is normally skipped when it reads busy or has no fresh load reading. When the operator says a shared machine should keep taking test runs anyway, set `"takesWorkWhenBusy": true` on that machine's entry in `monitoring.localVerify.peers` on the coordinator; remove it to go back. While it reads busy it is offered pull requests only, never the check of main. Short memory, a machine below the size floor and a machine outside the pool still keep it out, and each use is logged as `peer-busy-allowed` in the Local Verify log. Set it only on the operator's word for that named machine.
