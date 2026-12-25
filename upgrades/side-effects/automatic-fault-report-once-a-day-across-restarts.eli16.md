# The same automatic fault report is filed once a day, also across a restart

When something inside the agent does not work and a fallback steps in, the agent files a report about it by itself. That is useful once. It is useless when the same report is filed every few minutes: the list holds the newest thousand reports, and on 24 December 2026 all but four of them came from one single feature. Not one report by a person was left in it; the flood had pushed them all out.

Since that evening the same fault is filed only once a day. But the program kept this in its head, and at every restart it forgot. Four restarts within an hour filed the same three faults four times.

The list of reports itself does not forget. So now the agent looks there first: is the same automatic report already on file from the last 24 hours? If so, it does not file it again. A different reason is a different report and is filed at once, and after a day a fault that is still there is filed again.

Reports that a person or a conversation files are never compared and never held back. Every occurrence of a fault still stands in the agent's own log.
