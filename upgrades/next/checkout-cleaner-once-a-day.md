<!-- bump: patch -->

## What Changed

The cleaner for finished work copies makes one complete pass a day instead of one every hour and one more after every server start. It still looks every hour whether a pass is due, and a restart neither starts a pass nor puts it off. A pass that broke off, or that stopped at its limit of removals, is continued at the next look. What it removes and what it keeps stay the same.

## What to Tell Your User

Your agent's computer has a little more room for other work. Finished work copies now go within a day instead of within the hour.

## Summary of New Capabilities

None. An existing cleaner works less often.

## Evidence

Measured on 29 December 2026 on one computer with about 220 work copies: one pass took 80 to 95 seconds of processor time and removed nothing. Two passes began 15 minutes apart, because the server had started twice.

One case lets the server start again and again through several days of an invented clock and counts one pass a day; with nothing on record, or a time that cannot be, one pass comes a quarter of an hour after the start, never at once; a pass that breaks off is made up at the next look. One case reads the record on disk: only a run with its own final report, a readable list and no early stop counts as complete.

Rollback: take this change back; no setting and no record has a new form. LIVE: on with the installation.
