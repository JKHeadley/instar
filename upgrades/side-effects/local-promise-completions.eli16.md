# Local reports count the latest delivery of a promise

A promise can be reopened after an initial delivery. If it is delivered again today, a report of today’s work should include that delivery once. The old record could leave it on the day of the first delivery.

The agent now records completion times locally unless the owner turns recording off. An existing choice survives the update. If a completion reaches the record again, only a later time can replace the stored time. Replaying the same event or an older one leaves the count alone.

The record stores identifiers and times. It does not send the words of the promise elsewhere. If storage fails, the agent keeps working and the summary shows the gap. Recording can catch up from the promises when storage is available again.

To stop recording, turn it off in monitoring settings and restart the agent. The change leaves existing rows in place.

To stop recording, turn off the local ledger and restart the agent.
