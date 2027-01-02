# The daily source check no longer walks through old notes

## What Changed

The daily run reads no notes. Files named in a request are checked as before, with twenty checks and ten retries a run. The first run after the update clears what the walk had left in the report.

## What to Tell Your User

If an agent asks you about old notes without a source, that stops after the next daily check. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, eight planned cases fail by comparison: old and new notes are checked, old retries use up checks, and old findings stay in the report. With the change they pass. The cases run the daily check on invented notes and messages: a daily run with an old and a new note makes no model check, a waiting message is still judged, a named file is judged as before, and an old report loses only the findings of the walk. A second run takes nothing more away.
