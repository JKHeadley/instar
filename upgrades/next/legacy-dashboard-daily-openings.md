# Daily openings of the old dashboard

## What Changed

The first successful visible session list read after owner verification adds one opening to the day. Later refreshes of the same page add nothing. Each server keeps its first partial UTC day and up to fifteen recent dates locally. The existing pool read adds only whole days shared by all machines. A machine that cannot answer makes the result unavailable. A day the server slept after installation counts as zero when it returns. A failed write leaves that day unknown and does not interrupt the dashboard. If the server restarts while the disk still refuses writes, the in-memory warning can be lost and the day may later read as zero. Never rely on this count alone to remove a page.

## What to Tell Your User

You can see how often you opened the old dashboard with a verified owner sign-in. Only daily totals are saved. A missing reading means the count could not be confirmed.

## Summary of New Capabilities

The existing pool read can supply complete daily totals for the dashboard project.

## Evidence

The tests cover a failed first poll, repeated polls, an ordinary agent token, owner verification, three sleeping days, twenty days of retention and a failed write. They also check that a missing peer cannot produce a partial total. The queue tests now simulate a failed rename after application startup so that the intended queue write fails. Both checks passed on the Mac mini. The tests cover a failed first poll, repeated polls, an ordinary agent token, owner verification, three sleeping days, twenty days of retention and a failed write. They also check that a missing peer cannot produce a partial total. The queue tests now simulate a failed rename after application startup so that the intended queue write fails. Both checks passed on the Mac mini.
