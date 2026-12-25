---
title: Report number and version on the feedback receipt
---
When I file a report with `POST /feedback`, the answer's `message` starts with the report number and the Instar version this machine was running, for example "Report fb-135e3043-add, filed on Instar 1.3.1944." The same two values are in `id` and `instarVersion` (`null` when the version is not known). When I tell the person I filed a report, I give them that first sentence as it stands, so they can later compare the affected version with the version a fix shipped in. The receipt does not say that anything was fixed.
