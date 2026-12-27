# The cleaner of old logs leaves database files alone

## What Changed

When your agent cleans its old logs, it leaves database files as they are.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The cases use small real files in a test folder, among them a real database. The cleaner was not run on any machine for this change. None of the logs that Ladder Operations looked at on 26 December 2026 held a zero byte. New cases cover: each of six name endings is skipped and stays byte for byte the same; a real database under a text name is skipped, still opens and passes its own check, while the text file beside it is cleaned; an unfinished write in a database is not completed after a restart, under either name; a binary file that is no database is left alone too, at its start, behind a long piece of text and after a restart; a long text file with a character on the border of two pieces is still cleaned, and an unfinished write in a text file still completed. A zero byte far behind the start of a log, and one in a very long JSON line, stop the cleaning there; the same long line without it is cleaned and stays valid. Twelve cases fail without the change.
