# The Conversations list and tree appear without waiting for the shared record

## What Changed

While the record shared by all machines is not ready, the Conversations list and tree now come from the project list. On the web, “All” lists the chats. In the phone and Mac apps they stand under their projects. The page no longer says that shared groups are not available. It says “Your own groups are still loading.” only on a machine that holds such groups and has not opened them yet. A new setting lets the shared record rest on a machine that holds none of it. A group the owner makes meanwhile is kept, and the page says that it is saved and not shown yet.

## What to Tell Your User

Conversations now lists your chats also while one of your machines is off, and the phone and Mac apps show them under their projects. You do not need to do anything.

## Summary of New Capabilities

With multiMachine.conversationGraph.sharedRecordRests set to true, a machine that holds none of the shared record leaves it closed and answers from the project list. The setting is read at the start and is off unless it is set.

## Evidence

To be looked at after the installation: open Conversations on the web, the phone and the Mac while the shared record is not ready, and see the chats in the list on the web and under their projects in the apps. Eight cases fail on the code before the change, exactly the ones that were planned. Five fail on their assertion; they are the proof. Three cannot run without the change; no proof of the old fault: one calls a function that is new, two read whether the shared record rests, and that value is new. With the change all 35 cases of the four test files pass, on a Mac and on Linux.
