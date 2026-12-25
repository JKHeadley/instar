# The folder map gets finished after a start

## What Changed

After a start the server builds a map of the agent's folder. If other checkouts of a project lay inside, it walked through all of them, ran out of time and kept no map, and the reads held the server. Other checkouts are now named but not entered, the reads no longer hold the server, and the map is published before old entries are cleared away.

## What to Tell Your User

After a restart your agent answers sooner, and its map of the project is up to date again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 24 December 2026 with the new code on the real folder of that agent, by a separate program that wrote to another place. The walk ended after 12.6 seconds, and a second time after 22.7 seconds, with 27,870 entries. The longest hold was 27 thousandths of a second. The old code did not end within ten minutes there. Three new tests check that another checkout is named but not entered, that the walk makes no blocking read, and that the map is there even if the clearing runs out of time.
