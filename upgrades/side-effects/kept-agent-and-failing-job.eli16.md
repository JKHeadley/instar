# A restored agent is kept and a failing job reaches the one that can repair it

**Change class:** correction — corrects: observed: on 25 December 2026 a made-up copy of an agent, cloned with the real ignore rules, had no settings, and the restore steps of the setup wizard could not go on; on 25 December 2026 a broken scheduled check went unnoticed by every agent, its notice was filed where no agent reads it, and the row stood on the list of the owner; on 22, 23, 24 and 25 December 2026 the lead reported test machines as flapping during ordinary updates — surface: the setup wizard, restore from GitHub, and "instar init --standalone" and the notice about a scheduled job that keeps failing and the alarm that a machine is flapping in and out of the verify line comes only when a machine really goes in and out

These three small changes share no file and are tested together.

If you bring an agent back from GitHub, its settings are never in that copy. The setup wizard now makes them with a new key and keeps the identity, memory, jobs and people. Creating a new agent under the name of a restored one is refused, and nothing is changed.

Agents run small jobs on a schedule. When one keeps failing, the scheduler writes a notice for the owner, but such notices are quiet, so nobody reads them. Now the agent session that can repair the job gets one message per outage. The line "Scheduled jobs keep failing" stays on the list of the owner only while no agent could be reached. Without a named session everything stays as it was.

One machine leads the test line and watches whether the others run the same version. An update puts the lead ahead for a few minutes until the others follow. When that happened more than three times in a day, the lead told its owner that every test machine was going in and out of the line. Now a quick catch-up is not counted. Taking longer than 15 minutes, a failed repair, any other reason, and falling behind on the same version twice still count.

To undo all three, revert the change.

## A restored agent without settings is not written over

An agent can be brought to a new machine from its copy on GitHub. The copy holds who the agent is and what it remembers. It never holds the settings, because they contain a key.

The setup wizard did not expect that. Its steps wanted to change the settings file, and there was none. They also showed the command for a brand-new agent. That command asks only one question, "are there settings?". In a restored copy the answer is no. It would then write a new, empty identity over the restored one. It is like moving into a flat that is already furnished, and the movers throw everything out because there is no name on the door. This was found on 25 December 2026 with a made-up copy and by reading the code. No loss has been reported.

Now the command also asks whether an identity is there. If so, it stops, changes nothing, and names the right command.

The wizard uses that right command. It adds the missing settings with a new key and leaves the rest alone. If the settings are still missing afterwards, the restore stops, because the server would otherwise run without a key.

There is a second, newer kind of copy that holds only the inside of the agent's state folder. The wizard now recognises it by its files. It says that the identity was found and that it cannot put such a copy in place yet.

To undo the change, revert it.

## A scheduled job that keeps failing reaches the agent that can repair it

Agents run small jobs on a schedule. One of them checks regularly whether a project has stopped moving. On 25 December that check itself broke.

The scheduler did notice. After the third failure it wrote a notice for the owner. But notices from jobs are quiet by default, so this one went into a file that nobody opens, and the scheduler then waits a day before it says it again. Later the line "Scheduled jobs keep failing" appeared on the owner's list, although he could do nothing about it.

Now the scheduler also writes one message to an agent session. A job can name that session with a tag. If it names none, or that session is not running, a second session from the settings gets the message. It is one message per outage, not one per failed run. After the job has worked again, a new outage brings a new message.

As soon as an agent session has the message, the line leaves the owner's list. It stays on the Health page. If no session could be reached, the line stays on the owner's list, so a failure never becomes invisible, and the message is tried again when the notice for the owner is due again.

An agent where nobody sets a tag or the setting behaves exactly as before.

## Several updates in a day are no longer reported as a flapping test machine

A teacher notes who falls behind the class. Anyone who falls behind more than three times in one day gets a letter home, because something may be wrong.

Now the class gets a new book several times a day. The teacher opens it first. For a few minutes every pupil is still holding the old one. The teacher writes "behind" each time, and by the afternoon every pupil has a letter home, although each of them picked up every new book within five minutes.

After four days of such letters nobody reads them properly any more. That is the real harm: on the day a pupil truly has a problem, the letter lies in the same pile.

The change is small. If a pupil picks up a new book within 15 minutes, that is not written down as falling behind. Four things are still written down: taking longer than 15 minutes, failing to pick it up, any other reason, and falling behind on the same book twice. The last one matters, because a pupil who keeps losing the same book does have a problem.

The other letters stay too: the one after half an hour away, and the one when a repair has failed twice.

What changes for you: fewer false alarms on days with many updates. If the change is wrong, we take it back in one step, and the letters come as they do today.
