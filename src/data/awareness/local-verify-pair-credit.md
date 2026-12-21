---
title: Paired verification on a designated worker
---
When two verification jobs run together, check the coordinator's authenticated `GET /local-verify` response under `peers.pairCredit`. The field appears only on an installation provisioned for the trial. It shows spent reservations, a blocking reason, the latest disposition and elapsed milliseconds. A spent reservation means the coordinator reserved an attempt. It does not prove that either change passed or landed.

If a repair is waiting or an attempt remains uncertain, leave the evidence intact. Let the coordinator reconcile the signed answer with the worker slot. Never use a free slot as proof that an earlier request was cancelled. A lost prediction needs a normal verification on the live base. Installation, restart and a change of lease cannot authorize further pairs.

A journal alarm stops new change starts on the coordinator, including unrelated changes. Preserve every file and involve Operations to restore a verified snapshot that includes all spent reservations. An armed request with no reply can stay reserved indefinitely. A later lease can retire the original attempt only after signed evidence and a fresh worker exit check. It cannot reuse the result for credit.
