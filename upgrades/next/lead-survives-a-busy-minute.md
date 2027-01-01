# The leading computer keeps the lead while the other one is busy for a minute or two

## What Changed

Without a setting, the lead lasts 180 seconds instead of 60.

## What to Tell Your User

If your agent runs on more than one computer, a busy second computer no longer makes the first one restart. The price: if the leading computer stops suddenly, another one takes over up to two minutes later than before.

## Summary of New Capabilities

None. An existing protection becomes less easily upset.

## Evidence

Seven cases failed on the code before this change, among them the one with two silent minutes: the other computer was allowed to take the lead after 60 seconds. With the change the lead stays. In both mixed cases there is no second in which one computer leads and the other may take over. Cases with invented computers: two silent minutes and the old and the new default side by side in both directions, all with the real lease class that decides who leads; a value that was set, a slower heartbeat, and short and long failover times.
