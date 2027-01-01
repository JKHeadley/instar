# When a conversation is deleted, its words also leave the private copies in the decision log

## What Changed

When you delete a conversation, a development agent also removes its words from the private copies it keeps of its own checks.

## What to Tell Your User

Deleted words now also leave these copies. You have nothing to do.

## Summary of New Capabilities

None. Deleting a conversation now also reaches these copies.

## Evidence

Only after a deletion: one walk over the day files of the log, normally 14 of them. Files without such a copy are read and not written. No model call and no network. The cases use invented words and throwaway folders. They go through the real log, the real delete path of the app and the real server. One question with words of several messages and an answer that quotes it lose both. Rows that are not written yet lose the text too. A check that finishes after the deletion cannot bring the words back. A deletion made on another computer has the same effect. A day that cannot be cleared does not keep the others from it, and the clearing goes on after 30 seconds or at the next start. Rows of other kinds stay letter for letter, and a copy made later stays.
