# A job with nothing to do is not shown as late

## What Changed

A job whose check found nothing to do is no longer shown as late.

## What to Tell Your User

Nothing to do. In the job list, late now means that a job was not asked, or that its check did not answer properly.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the job list is read once: a job whose check answered cleanly since then is not late. The real scheduler ran made-up jobs with small real checks. After a clean "nothing to do" only the next time had changed. A check with an error text, one with another exit code and one ended from outside kept the old time. A failed job kept its failures, an active run was not touched, and a machine that may not write left the record alone. Through the real job list both pages say that the asked job is fine, and that the missed one and the one with a broken check are late. Tried by hand on the old and the new code with nine made-up jobs.
