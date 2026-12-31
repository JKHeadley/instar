# The owner can delete a group on its page, and no conversation goes with it

## What Changed

The page of a group now has “Delete group” under More. Before you confirm, the page says where its conversations will be: on their own in your chat list, or still under the conversation they belong to. Only the group goes. Undo in the same dialog brings it back with its conversations.

## What to Tell Your User

You can delete a group you no longer need. No conversation is deleted, and the page tells you first where each one will be. If you change your mind, tap Undo right there.

## Summary of New Capabilities

The owner can delete a group on its page in Conversations while the shared record rests, and undo that in the same dialog. POST /chief-of-staff/groups takes `why`, one sentence, to make a group like one the owner deleted.

## Evidence

To be looked at after the installation: on the installed page and with an invented owner, delete a group, find its chats and take the removal back. Eight cases fail on the code before the change, exactly the ones that were planned. All eight fail on their assertion; they are the proof. Every case can run without the change. With the change all 67 cases of the five test files pass, on a Mac and on Linux.
