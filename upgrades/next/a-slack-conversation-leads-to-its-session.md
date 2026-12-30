# A Slack conversation shows the way to its session

## What Changed

An open Slack conversation in Chats now has the line about its session, matched by the full name of the conversation and by its computer.

## What to Tell Your User

When you open a Slack conversation in Chats, a line now says whether a session is working on it, and one tap opens that session, as with your other conversations.

## Summary of New Capabilities

Chats shows for an open Slack conversation whether a session is running for it, with a link to that session.

## Evidence

To be looked at after the installation: with a throwaway agent and an invented Slack conversation, the line with a running session and without one. One case runs the real page: the list holds a Slack conversation, two computers have a session with the same name, and the link leads to the one on the right computer. Two cases test the function that finds the session: the same number and name on two computers, another thread, a stopped session, and a computer that did not answer. These three fail without the change. An older check that read the source text and asked that Slack is left out is replaced by them.
