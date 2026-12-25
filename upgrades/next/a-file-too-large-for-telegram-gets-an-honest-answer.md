# A file that is too large for Telegram gets an honest answer

## What Changed

A file over 20 MB was answered as if it had arrived. The answer now names the limit and what to do.

## What to Tell Your User

Send a smaller file or a link.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report of 21 December names the limit and the missing answer. On the code of today a document of one byte over 20 MB is answered with "Received by Instar." in the new test. New tests for both ways a Telegram message arrives: one byte over the limit, exactly at the limit, one byte under it, and no size named. Only the first gets the new sentence. A further case has the server away: the caption is still kept for later and the sentence is still sent. Four cases fail on the code of today. An older test counts the three confirmations of receipt by their text; it now also accepts the one for a document that can carry the new sentence, and the count stays three.
