# A backup machine stops re-checking reminders every second (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 a standby machine's server log grew by about 1,600 identical silent speaker decisions every 2 minutes (Stewardship counted 1,619 in 120 s, about 100 MB a day), because PromiseBeacon re-armed every commitment it may not speak for at the 1 s floor — surface: src/monitoring/PromiseBeacon.ts fire() re-arm on a non-speaking verdict

When several machines share a conversation, only one of them sends the follow-up reminders on open promises. The others were checking every single second whether it was their turn yet, and writing a log line each time, which filled one machine's log at about 100 MB a day. Now a machine that is not sending checks once a minute instead. If the sending machine goes away, a backup still notices, at most about a minute later than before; reminders normally go out every 20 minutes.

## Seen before

- **Searched:** recent reminder changes and open work on the same code.
- **Found:** none found for this check (searched 15 Dec 2026); a similar floor was added earlier for a different reminder path.
- **Differs:** this is the first fix for the waiting machines.
