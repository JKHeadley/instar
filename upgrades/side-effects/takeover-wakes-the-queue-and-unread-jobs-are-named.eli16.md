# A waiting message goes on right after a takeover, and the job list names a job whose file could not be read

**Change class:** correction — corrects: observed: A scheduled job disappeared from the list when its file could not be read, leaving the agent without an explanation; on 25 December 2026 a machine took over a conversation from one that was away, and the message that waited in it was delivered two minutes and eighteen seconds later — surface: the list of scheduled jobs that an agent checks and the takeover of conversations between an owner's machines

These two small changes share no file and are tested together.

If a scheduled job disappears, your agent can now check whether the service had trouble reading its file. The list gives the short job name and a reason to check the file without showing its contents or location. This can help you correct the original job before creating a second copy.

If you use more than one machine and one of them goes away, another can take over its conversations. A message that was waiting there now goes on at once; before, it could lie for some minutes. Switching the takeover off, or leaving out one of your machines, now counts within the next round without a restart.

To undo both, revert the change.

## The job list names a job whose file could not be read

A scheduled job can have a file of its own. If the service cannot read that file, it cannot put the job on the schedule. On 1 and 14 December, people reported jobs that had disappeared from the list. Looking at the list gave the agent no way to tell whether the job had been removed or whether something was wrong with the file.

The agent can now check the rejected jobs before trying to recreate missing work. When the service has a safe short name for the job, it shows that name and a reason to check the file. Several problems with the same job produce one entry. The list leaves out the contents of the file and where it is stored. A job that loaded successfully stays off this list even if the service found a related warning.

The same information can travel between machines. An older machine expects every rejected job to have a position in a shared schedule. If it sees a newer entry without a position, it treats the whole rejection list from that machine as unknown. The agent can check the machine that holds the job directly.

To undo the change, revert it.

## After a takeover the waiting message goes on at once

When a machine goes away, another one can take over its conversations. A message that came in meanwhile waits in a queue. On 25 December that takeover worked, but the message then lay for more than two minutes. The queue looks for work at growing intervals, and it had just begun a long pause. Nobody told it that the reason for waiting was gone.

That is like a letter for a neighbour who has moved: the new address is known, but the postman only comes by again in five minutes. Now the takeover rings his bell, for this one letter only. The queue then does what it always does, with its own checks, and all other messages keep their pace.

The second part concerns the settings. An owner may leave a machine out of the takeover, for example a laptop that sleeps on purpose. Until now that counted only after the server had been started again. If the machine was shut down before that, its conversations moved although the owner had said no.

Now three settings are read again before each round: whether the takeover is on, whether it only practises, and which machines are left out. Switching it on is the exception: if it was off when the server started, it stays off until the next start, because part of what it needs is prepared only then. All numbers, such as how long a machine must be silent, also stay as they were at the start. If the settings file cannot be read, the last good reading counts, and practice mode is never left by accident.

To undo the change, revert it.
