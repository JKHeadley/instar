<!-- bump: patch -->

## What Changed

Managed graph witnesses and registered peer witnesses now open a fresh HTTP
connection when starting a signed inventory export. A closed idle
connection can no longer interrupt that request through socket reuse.
A registered peer is sent each inventory start at most once: after a
dropped or refused answer the start is not offered to the peer's next
address, so one start can no longer take two snapshot slots. Other peer
requests keep trying the next address as before.

## What to Tell Your User

The conversation graph is less likely to become temporarily unavailable
when it asks another machine for its inventory after a quiet period, and
a failed inventory start no longer takes a second snapshot on that machine.

## Summary of New Capabilities

None. This improves reliability of the existing signed inventory read.
