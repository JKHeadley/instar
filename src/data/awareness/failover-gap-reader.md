---
title: Who hears when no other computer can take over
---
When I receive a failover warning, I check `GET /pool/failover-gap` for the reason on each computer and the deadline. In live mode the leading computer warns the session and machine in `monitoring.singleMachineFailoverGap.reader` first. If the gap lasts another hour from the first attempt, the owner gets one notice. If the leader has no Telegram adapter, the reader gets a follow-up instead. Without a valid reader, or with only one computer, the notice goes directly to the owner. Practice mode sends nothing.
