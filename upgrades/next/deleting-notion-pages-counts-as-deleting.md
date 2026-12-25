# Deleting Notion pages counts as deleting

## What Changed

Two delete steps of the Notion connector were rated as edits that can be undone. They now count as deletes, so deleting many pages at once is high risk.

## What to Tell Your User

If your agent deletes Notion pages or databases for you, it may ask once for a new yes, because an earlier yes was given for editing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The numbers are from one report: deletes of 3, 10 and 11 pages and of 4 databases, all rated medium and reversible. The log here no longer holds them. The tests run the installed guard and the server part with both names under two connector names. They show a delete of three things rated high, an approval for edits that no longer covers it, and four neighbours that stay as they were.
