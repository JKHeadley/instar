# ELI16: update steps stop on time, even when the server is frozen

When an agent updates itself, it runs a few commands: install the new version with npm, rebuild one native piece, and check the new build starts. Each had a time limit, for example two minutes for the install. But the limit was a timer inside the agent's own server. If the server freezes for a while, which these servers sometimes do, the timer cannot fire until the server wakes up. On the Studio this meant one install ran for almost six minutes against a two-minute limit, three times in a row. The stop signal also went only to npm, so the helper programs npm started kept running and kept the disk busy.

This change starts every update command as the head of its own group of processes and also starts a tiny separate watchdog program. The watchdog does nothing but wait for the limit and then stop the whole group, politely first and by force a few seconds later. It is a separate program, so it keeps time even when the server is frozen, and it still does its job if the server restarts in the middle. When the command finishes in time, the watchdog is stopped so it never lingers. The server also keeps its own timer as a second path.

The failure message now names the step and the limit, such as "npm install instar@1.3.2162 hit its 120 s limit after 121 s". That tells whoever reads the log exactly which step was slow.

Tests use real programs: a command that sleeps is stopped at its limit and its helper is stopped too; a test that freezes the test's own event loop for 2.5 seconds shows the command was already stopped by the watchdog before the loop woke up; too much output is stopped; a normal quick command leaves no watchdog behind.

What this does not do (separate follow-up): clean up old leftover install folders, and tell the update owner after repeated failures. On Windows there are no process groups in this sense, so it keeps the old in-process limit there.

The risk is small. Commands that finish in time behave the same. Undoing the change restores the old behaviour.
