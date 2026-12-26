# A long note of a job is cut to what fits, not dropped

## What Changed

A long note that a job leaves for its next run is now cut to what fits, with a mark at its end. Before, it was dropped, and the next run got an older note.

## What to Tell Your User

Nothing to do. A job whose notes are long should put the most important thing first.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 25 December 2026 with a made-up job in plain Node. Before: with a note of 3,000 letters the stored record had no note. After: records of 2,047 and 2,048 bytes; a note exactly at the limit stays whole, one byte more and it is cut; a reflection written later leaves 1,630 of 1,666 letters. Nine new cases, eight of which fail without the change: a long note arrives up to where it fits; exactly at the limit it is whole, one byte more and it is cut; four kinds of letters that take more than one byte are never halved; a reflection written later does not push the note out, and the mark stands there once; and when nothing fits, the next run gets none instead of an older one. The ninth holds before and after: a run without a note does not hide the one before it. One old case now says what is so.
