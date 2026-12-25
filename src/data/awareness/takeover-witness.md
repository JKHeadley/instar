---
title: A machine takes over a lapsed lead only with a witness
---
When `multiMachine.takeoverReadyPool.takeoverWitness.enabled` is true on a machine, it takes over another machine's lapsed lead only when another machine has answered for two minutes without naming a live leader, or when nobody answers and Telegram has held messages nobody fetched for five minutes. If nobody answers and no message waits, it stays out. The server log says why in `takeover-witness: ...` lines. It is off unless set; read the log before saying why a machine did or did not take the lead.
