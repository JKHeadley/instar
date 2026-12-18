# Measuring a test job while its processes change

## The problem in one breath

A test job can start or finish a process while the Mac is counting how much memory the job uses. If the counts disagree, the machine stops the trial because it cannot tell whether other services have enough memory left.

## What already exists

The Mac checks the process list against system counters. A separate watchdog stops the trial when available memory drops below the safety floor, memory pressure rises too far or measurements become unreliable.

## What this adds

When the counts disagree or a live process is missing from the list, the helper discards that reading and tries again from scratch. It can make up to three attempts in total. A retry can start only within the first quarter of a second.

## The safeguards

Each attempt must account for the whole group on its own. The helper never combines partial readings. If the counts still disagree, the measurement fails and the watchdog stops the trial. A failure to read the system counters or obtain the process list still stops the measurement immediately. The helper still has 1.8 seconds to finish, and the watchdog still rejects stale readings after two seconds. The memory floor and the rules for stopping processes stay the same.

## What ships when

The update delivers the helper and tests for changing process lists, persistent gaps and the retry limit. It leaves the machine’s scheduling settings alone. A successful measurement does not establish that the machine has enough memory for a full run.

## What you need to do

No settings need to change. If a trial stops because memory actually ran low, the machine still needs more free memory before it can take that workload.
