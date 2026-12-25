# A read message is not looked at again

## What Changed

Every 15 seconds the server looks for messages between sessions that must be sent again. It looked at every message it had ever stored, also at those read long ago. Read messages are now left out.

## What to Tell Your User

An agent whose sessions have exchanged many messages works more lightly and answers sooner.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 24 December 2026 on the real folder of one server, in a process of its own: a round took 4.2 to 6.3 seconds of computing before and 0.3 to 0.6 after, on the main thread about two seconds before and 0.1 after. Of 40,000 stored messages looked at, none had ever left the state of being read. Two new tests check that a read message is not looked at again while the others are, and that no step leads out of the state of being read.
