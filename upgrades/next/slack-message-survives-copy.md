# A Slack message is no longer lost when its search copy cannot be saved

## What Changed

When the store for searchable conversations is on, every Slack message is also saved there as a copy. When saving that copy failed, for example on a full disk, the message itself was dropped before the agent saw it. It now goes on to the agent, and the failed copy is reported. A reply that Slack already has is no longer reported as a server error when its copy fails.

## What to Tell Your User

If I cannot save the searchable copy of a Slack message, I still read and answer the message. Before, it could vanish without a word.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests on the current main show the fault: with a failing copy, a message and a shared file never reach the agent, and a delivered reply is answered with a server error. With the change they pass. The case was not looked for on live servers. The repair was first written in pull request #3263.
