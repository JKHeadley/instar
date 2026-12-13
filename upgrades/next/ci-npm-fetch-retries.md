<!-- bump: patch -->
## What Changed
The project's CI now retries downloads from the npm registry more patiently. Every `npm ci` step in the CI workflow gets 5 retries with waits of 20 to 120 seconds, instead of npm's default of 2 retries at 10 to 60 seconds. This changes only how the project's own tests are run on GitHub. Nothing in the installed package changes.

## What to Tell Your User
Nothing changes for you. This makes the project's automated test runs fail less often on a brief network hiccup, so fixes reach releases with fewer false alarms.

## Summary of New Capabilities
No new capability. CI is more tolerant of short network failures when installing dependencies.

## Evidence
Main CI failed on a single registry connection error (ETIMEDOUT, or IPv6 ENETUNREACH) on 5 or more different commits between 2026-12-03 and 2026-12-11, and each time one dropped connection failed a whole job. The settings are standard npm configuration (fetch-retries, fetch-retry-mintimeout, fetch-retry-maxtimeout) in a repo-root .npmrc, so they also apply to local installs.
