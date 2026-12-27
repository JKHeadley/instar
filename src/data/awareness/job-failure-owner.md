---
title: Who is told when a scheduled job keeps failing
---
When I create a job, I name its repair session with the tag `owner:SESSION`. After three failures in a row, or two for a high or critical job, the scheduler sends one message per outage. It tries the named session first, then the session in `scheduler.failureOwnerSession`. If neither is running, it chooses the most recently started eligible session on this computer, preferring one without a conversation channel. That automatic choice skips short job runs and conversations marked for other people. If nobody can take the work, the scheduler logs the missed delivery and tries again with the next notice. Whether or not a session receives the message, failing jobs stay off the person's Needs you list, because I handle the repair. They appear under Health once the failures in a row add up to five across jobs.

When I receive the message, I check `GET /jobs/SLUG/history` and repair the job or hand it to its owner. I handle this myself unless a step requires the person. I do not send them a failure report.
