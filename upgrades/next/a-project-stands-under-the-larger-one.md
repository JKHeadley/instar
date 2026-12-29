# A project that belongs to a larger one stands under it

## What Changed

A project that belongs to a larger project can stand under it in the chat list on the web.

## What to Tell Your User

If one of your projects belongs to a larger one, your agent can now put it under that larger project in your chat list on the web. It stays a project of its own. If you move it somewhere else or take it out, that counts, and your agent does not put it back.

## Summary of New Capabilities

The agent can place the own chat of a project under the chat of its parent project, if the list of projects names exactly that parent.

## Evidence

Each batch reads the list of projects one more time, from the copy the server already holds. No list of chats is read more often. The cases use invented projects. The parent is named only where every open project of a chat names the same one: a missing, a closed, a doubled and a second different parent, a project whose own name stands twice, and a circle all leave the chat where it is. A project is placed under its parent and nowhere else, keeps its own chats when it is taken back, and is not placed again after that. A removal by the owner that arrives late from another machine wins. One case drives the running server: refused while the list names no parent, placed when it does, taken back again. A reader who may not see the larger project still sees the smaller one, as a project of its own and without a hint of what stands above it.
