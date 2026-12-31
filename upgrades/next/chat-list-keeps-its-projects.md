# The chat list keeps every chat under its project after a change

## What Changed

A chat list or a project page that is asked for just after a change gets the last complete places, with the newest places in them. A chat that was just moved stands at its new place, and a move that was taken back is gone. If a place differs, such an answer has a version of its own, so nothing built from it is kept too long. It lasts one minute at most. If the record is read and the read fails, the list says at once that it cannot tell, as before. The first list after a change waits up to one second for the places of the app chats, as the very first list always did.

## What to Tell Your User

Chats no longer jump out of their projects for a moment when something in the project record changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: a session that did not write the change reads the list every few seconds across four changes of the project record. Every reading must hold the projects. Five cases were written for this. One boots the server, changes the record and reads the list at once: without the change the chats have lost their project, with it each one stands under its project and the moved chat under the new one. One holds that the first list after a change has the places of app chats. Three hold the new function: places stay after a change, a moved chat and a move taken back count at once, a decision is still told that it is not known, a change that moves nothing leaves the version alone, and a failed read, a full minute or a switched-off feature end it. These three cannot run without the change and are never called proof.
