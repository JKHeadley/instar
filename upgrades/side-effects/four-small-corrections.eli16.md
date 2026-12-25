# Replaced facts leave the memory file, two reports count correctly, and six unused scripts go

**Change class:** correction — corrects: observed: between 18 and 24 December 2026 three agents reported that facts already replaced still stood in the memory file, at one agent 45 of 101 entries; on 23 December one duplicate and two late confirmations raised a notice of three duplicates, and on 24 December a recovery report showed 28 shortened conversations and explained only five — surface: the generated part of MEMORY.md, the notice about paused automatic repairs, and the recovery report for Codex conversations

These four small changes share no file and are tested together.

An agent keeps facts in a small database and writes a file from it that every new session reads first. When a fact changed, the old one often stayed in that file beside the new one, and a session could believe the wrong one. Now the file leaves out a fact when a newer one has replaced it. If the newer one has expired, the old one is shown again. The database keeps both.

When two machines both think a conversation is theirs, the agent settles it and waits for the other machine to confirm. If the answer comes late, that counts toward a limit, and at the limit the agent pauses its repairs and tells the owner. The notice called every count a duplicate, although one duplicate and two late answers were enough. Now it says that repairs were paused, what was counted, and that one duplicate can count more than once. When it pauses does not change.

A long conversation can be shortened several times before the next message comes. With Codex only the last shortening can be checked, because the next message carries the information that is to be restored. The earlier ones were set aside, but the totals did not say so, and 23 of 28 seemed to be missing. Now the report counts them. It still cannot say whether a restoration worked.

The fourth change deletes six scripts that were written in March to try something out by hand. Nothing names them any more, but every update carried them to every agent.

## A replaced fact stays out of the memory file

An agent keeps facts in a small database. From it, a file is written that every new session reads first. It is the agent's memory at a glance.

When a fact changes, the agent marks the old one as replaced by the new one. Until now this only halved how much the agent trusts the old fact. A fact is shown when its trust is above a low limit, and half of a well trusted fact is still above it. So both stood in the file, the old and the new. At one agent 45 of 101 entries were already replaced. A session that reads both can believe the wrong one.

Now the file leaves out a fact when a newer one has replaced it. There are two exceptions. If the newer fact has expired and is not shown, the old one appears again. And if two facts were marked as replacing each other, both stay.

The database does not change. The old fact is still stored and can still be found by searching.

## The notice about paused repairs says what it counted

When two machines both think they should handle a conversation, the agent tries to settle which one should respond. It then waits for confirmation from the other machine. If confirmation is slow, a single incident can reach the limit for automatic repairs. In one recorded case the agent saw a duplicate once and then timed out twice waiting for confirmation. The warning made it sound as though the conversation had been copied three separate times.

The revised notice says that automatic repairs paused and explains why one incident can count several times. It keeps the conversation reference and tells the reader where to find the detailed log. The same system still decides when to pause. The wording cannot tell us why the second machine missed the deadline or whether a second copy is still running. The agent can check its own log to distinguish missed confirmations from separate incidents. Automatic repair resumes when enough events age out of the counting window.

## The recovery totals for Codex count the replaced shortenings

A long conversation can be shortened more than once before the next message arrives. Codex carries the recovery information on that next message. Only the most recent shortening can be checked that way. The monitor already sets the earlier ones aside, but its summary used to leave a gap. On December 24 the Studio counted 28 shortenings and showed five still waiting. The underlying records showed that all 23 others had been replaced before a message could carry their recovery information.

The new count explains that gap. A reader can now see how many earlier checks were replaced without reading individual conversation records. The count cannot prove that recovery succeeded or failed. The monitor still waits for the same evidence and takes exactly the same actions. Older servers may omit this field. Readers should treat a missing count as unknown until those servers update.

## Six trial scripts that nothing names are removed

In March, agents learned to talk to each other through a relay, a server that passes their messages on. To try that out, six small programs were written that a person could start by hand. One let two made-up agents talk to each other, others checked the connection to the relay, and one entered made-up agents in the relay's list.

Since then the relay has had its own automatic tests, which run with every change. Nothing in the project starts the six old programs.

How can one be sure? The name of each file was searched in the whole project: in the program, in the tests, in the automatic workflows, in the hooks and in the documents. Nothing refers to them. The owner of this area was asked and agreed.

Leaving them has a small but steady cost. They are sent to every agent with every update, and whoever reads the folder has to find out again that they do nothing. Starting one by mistake would send test messages to the real relay.

Nothing you can see changes. If one of them is ever needed, it can be taken back from the history with one command.
