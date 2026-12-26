# A sleeping agent wakes up before its next scheduled job

An agent that has nothing to do can go to sleep: its server stops and needs no power. A small part stays awake and starts the server again when a message comes in.

But an agent also has an appointment book: jobs that run at fixed times. The sleep function had a place for the next appointment, and that place was always empty. So the agent would have slept through its own jobs. That is one of the reasons why this function was never switched on.

Now the agent looks into its appointment book before it goes to sleep. If the next job is only a short time away, it stays awake. Otherwise it notes the time, and the small part that stays awake starts the server a little before it. If the note cannot be written, the agent does not sleep. If the note cannot be read, the server is started at once: better awake than a missed job.

There was a second fault. Right after its start, before anything had happened, the agent counted as having been quiet for ever, and could have gone to sleep at once. Quiet time now begins when the start is finished.

Sleeping stays off. The first try is made with a test agent that has nothing else to do.

To undo the change, revert it.
