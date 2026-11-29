# Every machine re-sends its own unsent feedback

**What this is.** When an agent reports a bug or idea, it saves the report on its own machine and sends a copy to the maintainers' central collection. If that first send fails, for example because the network drops or the collection is busy, the report is marked "not yet sent" and should be sent again later.

**What went wrong.** The only thing that re-sent reports was a scheduled job. On an agent that runs on several machines, only the lead machine runs scheduled jobs, and the job only looks at the reports stored on the machine it runs on. So a failed send on any other machine was never retried. On 29 Nov the Laptop had 33 reports from 25 to 28 Nov still waiting. Two smaller problems made it worse. Each machine keeps only its newest 1,000 reports and threw away the oldest, even unsent ones, which are the only copy. And a re-send pass read the list, spent time sending, then wrote its old copy of the list back, which could erase a report that arrived in the meantime.

**What changes.** Each machine's server now re-sends its own unsent reports two to seven minutes after starting (a random extra wait, so machines restarting together do not all send at once) and then every 30 minutes, whether or not it is the lead machine. Only one re-send pass runs at a time. The existing rate-limit backoff still applies: if the collection says "slow down", the pass stops and waits. When the list is full, already-sent reports are dropped first, and an unsent report goes only if every report left is unsent. A re-send pass now re-reads the list before saving, so nothing submitted meanwhile is lost.

**What stays the same.** The scheduled job still exists and still works on the lead machine. The address, the identification headers and the signing are unchanged. A machine with feedback turned off in its settings still sends nothing.

**Decision needed.** None for this change. It is reversible by reverting the commit.
