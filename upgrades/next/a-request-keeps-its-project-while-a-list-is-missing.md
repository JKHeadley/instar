# A request stays with its project while one of the two project lists cannot be read

## What Changed

While one of the two project lists cannot be read, a request that already has a project keeps it. That holds also when a card, a name in the message or the conversation points to another project. The next pass that reads both lists decides as before. A request without a project can still get its first one from the list that answered. An agent whose list of work is switched off is not affected, because a list that is off still answers.

## What to Tell Your User

What you ask for stays with its project, also while one of my two project lists cannot be read for a moment.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The fault shows only while one list fails, and the two cases in the test hold exactly that state. After the installation the drafter looks on the real list, by 9 January 2027, for requests whose project stands on no list and for requests that changed their project; that is where a link kept too long or moved wrongly would show. Cases in one existing test file, with invented names and sentences: the first list missing, the second list missing, both missing, and two good passes after that, with one single judgment in all. Both fail without the change on the comparison of the stored project. One more case passes with and without the change: with the sources of the list of work switched off, or when nothing tells whether the lists answered, a request still follows its conversation.
