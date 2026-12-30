# The agent can place a chat under a group, as it can under a project

## What Changed

The agent can place a chat under a group that is made of one chat and everything under it, or under a chat that already stands there. Before, only a project was accepted.

## What to Tell Your User

When your agent opens a new chat for something that lives in a group, it can put the chat there right away. You find it with the others. If you put a chat somewhere yourself, your choice wins.

## Summary of New Capabilities

The parent in POST /chief-of-staff/placements may now also be the chat a group is made of, or a chat under it.

## Evidence

To be looked at after the installation: place one new chat under a real group and see it there on the web and in the apps. Two cases fail on the code before the change, exactly the ones that were planned. Both fail on their assertion, because the place is still refused there; they are the proof. Every case can run without the change. With the change all 29 cases of the three test files pass, on a Mac and on Linux.
