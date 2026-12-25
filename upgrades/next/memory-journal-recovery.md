<!-- bump: patch -->
## What Changed

After database damage, memory recovery reads the journal in batches of 256 lines and lets other work run between batches. If recovery stops halfway, the next start retries it. The default automatic recovery limit rises from 50 to 200 MiB. A positive custom limit still takes precedence.

## What to Tell Your User

I can now recover a larger memory after database damage. The first start after damage still takes time. I keep the journal and warn in the server log when it reaches 80 percent of the limit. Above the limit, the journal needs a manual restore after damage.

## Summary of New Capabilities

This fixes the existing recovery process. No new setting is required.

## Evidence

A trial restored 203,030 entries and 194,282 links from a 200 MiB synthetic journal. A timer measured the longest pause at 1.01 seconds during 18.3 seconds of recovery. Peak process memory was 216 MiB.
