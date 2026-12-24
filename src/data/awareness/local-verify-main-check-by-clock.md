---
title: Local Verify one check of main for several landings
---
When `monitoring.localVerify.mainCheckByClock` is true on the machine that leads the test line, a landing that got no credit starts no full check of main of its own; the existing clock starts one check for all landings since the last (after about four hours at the latest). A red or doubtful main still gets its check at once; a check that was only waiting behind it is left to the clock when main is green again. Off by default. Whether main is healthy is in `GET /local-verify/status`; each check left to the clock is a `main-check-left-to-clock` line in `logs/local-verify.jsonl`. If one of these checks finds a real failure of main, set the switch back to false: it takes effect without a restart.
