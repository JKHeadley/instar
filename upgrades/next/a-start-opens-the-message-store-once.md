# A start opens the message store once

## What Changed

After a start the server looks for messages between sessions that a stop left unfinished. It read all stored messages up to four times for this. It now goes through them once and keeps only the unfinished ones.

## What to Tell Your User

After a restart an agent with many stored messages is ready for you sooner and needs less memory.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 24 December 2026 on the real folder of one server, in a process of its own: one pass took 17.4 seconds of computing and 440 MB before, and a start makes three of them and the first message check. Afterwards the three steps together took 18.2 seconds and 51 MB, measured together with the change that leaves out read messages. Two new tests check that the steps at the start and the first message check open each message once, that they find the right ones, and that a failed pass is followed by a new one.
