# Account readings with an empty reset time reach the other machines

## What Changed

With account follow-me on (off by default outside development agents), an agent on several machines sends each machine a short record of every subscription account: its name, its status and how much of each usage window is spent. Right after a window resets, the reading has no next reset time for it. The record check refuses an empty time, so the whole record was dropped and the other machines kept the old one. The sender now leaves out only that window. The status and the other windows go through. The check itself is unchanged, so machines on an older version accept the record too.

## What to Tell Your User

Nothing you see changes. If I run on several machines and sharing account information between them is switched on, the copy each machine keeps no longer falls behind when a usage window resets. The account pages ask each machine directly and were not affected.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The log of a server showed such refusals again and again in December 2026, all by the record check. It writes at most one entry every ten minutes, so it shows fewer than there were. Reproduced with the installed version: an account with an empty 5-hour reset time was refused, and passed once that window was removed. Unit tests cover each of the three windows and an account with full windows. The change has not yet run on a live server.
