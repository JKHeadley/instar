## What Changed

Every machine now re-sends its own unsent feedback reports every 30 minutes, without waiting for a scheduled job. Before, the only re-send was a scheduled job, and on a multi-machine agent only the lead machine runs scheduled jobs. So a report whose first send failed on any other machine was never sent. The local list of reports also now keeps unsent reports when it trims to its 1,000-item limit, dropping already-sent ones first. And a re-send pass no longer deletes a report that was submitted while it was running.

## What to Tell Your User

Feedback you or I report from any of your machines now reaches the maintainers even if the first send failed. Before, reports from a standby machine could sit unsent indefinitely and were eventually dropped.

## Summary of New Capabilities

Unsent feedback on every machine is retried automatically every 30 minutes, honouring the existing rate-limit backoff.
