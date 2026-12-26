# An agent with an open run or a promise that falls due does not sleep through it

An agent that has nothing to do can go to sleep: its server stops and needs no power. Another change taught it to look into its appointment book first, so that it wakes up for its scheduled jobs.

But an agent owes people more than its jobs. It may be in the middle of a longer piece of work that pauses between two sessions. It may have said: I will report every half hour. Or: I will remind you tomorrow. Until now, nobody asked about these before the agent went to sleep.

Now the sleep check asks. A longer run that is still open keeps the agent awake. The next promised report and the next reminder count like an appointment: if it is close, the agent stays awake; if it is far away, it sleeps and is started shortly before it. While a report is just being sent, it does not sleep either.

A second fault turned up on the way. A report that falls into the quiet hours of the night is put off for ten minutes and tried again. If the server restarted in those minutes, nobody tried again. Now the start takes such reports up, and looks at the quiet hours again before anything is sent.

To undo the change, revert it.
