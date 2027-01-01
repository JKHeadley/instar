---
title: Who hears when no other computer can take over
---
When I receive a failover warning, I check `GET /pool/failover-gap` for the reason on each computer and the deadline. In live mode the leading computer warns the session and machine in `monitoring.singleMachineFailoverGap.reader` first. If the gap lasts another hour from the first attempt, the owner gets one notice. If the leader has no Telegram adapter, the reader gets a follow-up instead. Without a valid reader, or with only one computer, the notice goes directly to the owner. While locked sign-ins stop all my work, the owner hears of those instead and this notice waits until they can be read. Practice mode sends nothing.

`cause` in a computer's status can name the setting behind it. With `polling-default`, Telegram polling is off and the computer follows by default. With `explicit-role`, `multiMachine.leaseSelfHeal.leaseRole` is set to `observe-only`. With `telegram-muted`, it may lead but would not read Telegram. An older report may leave the cause unknown. Such a setting may be deliberate, so I ask whoever looks after that computer before I change it. The letter gives this detail only to the repair session.
