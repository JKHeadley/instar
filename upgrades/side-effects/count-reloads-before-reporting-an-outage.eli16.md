# A server that stays down through repeated reloads can still be reported

The watchdog checks whether an agent can answer. Sometimes it finds a problem it can fix and asks the computer to start the server again. The computer can accept that request even when the server fails to start. Previously, each accepted request erased the count of earlier failures. A server could stay down through repeated attempts without a notice.

The watchdog now remembers the attempts. It gives the server time to start and checks again. If the server is still down after three attempts, a later failed check can trigger the usual notice. The watchdog normally runs every five minutes. It can report the outage before another repair is due.

If the server comes back promptly, there is nothing to report. If a different program was using the port earlier but has since left, the notice no longer blames that program. Helper jobs can still be restarted without being mistaken for separate servers.

To undo the change, revert it.
