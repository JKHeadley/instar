# A Windows computer answers while its desktop helper installs

## What Changed

The server still waits for the desktop helper before it goes on with its start, but it no longer stands still meanwhile. The early health answer, timers and everything that already runs at this point keep working. Success and failure are handled as before.

## What to Tell Your User

On a Windows computer with remote desktop switched on, your agent answers during its start instead of falling silent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be counted after the installation (ACT-2799): how long the server is silent after its first ordinary start with this version, compared with the starts before. No start is made only for the count. Measured on 30 December 2026 on a real Windows computer with the real installer of the installed version, called once in each form beside a timer that ticks ten times a second. Blocking form, as today: the installer took 21.1 seconds and the timer was silent for all 21.1. Waiting form, as in this change: 22.0 seconds, and the longest silence was 0.1. Both ended well. Not yet shown is the whole start of a server with this change; ACT-2799 holds that count, due 8 January 2027. One case is red without the change and green with it: the last program call before the name of the installer has to be the waiting form. It reads the source, because this part runs only on Windows. The code reader tried both forms with a program that is stopped by the time limit: both end at the same time with the same error text, and only the waiting form kept a timer running. The cases about the error texts of the installer are green on both states.
