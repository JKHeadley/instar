# The WhatsApp notice of one agent no longer starts a clock at another

## What Changed

When a WhatsApp message is word for word one of the two automated notices ("No response after N minutes" or "The agent promised to follow up"), the agent no longer counts it as a message that waits for an answer, does not react to it and does not see it as a request. This holds in direct chats and in groups. In a direct chat it is still in the message log; in a group it is dropped before the log.

## What to Tell Your User

If two agents share your WhatsApp number, they no longer answer the automated notices of each other with new ones.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with two real adapters and a stand-in for the line between them: after one message, 12 notices in an hour before and one now. Five new cases with two real adapters and their real clocks. Three are planned to fail without the change: one agent answers and the other is silent, a promise that was not kept, and the same in a group; each must give one notice in an hour. Two are controls that pass before and after: the words of the owner count, also when they begin like a notice or quote one, and a command is carried out while a stranger is not heard. The line between the two is a stand-in, because a live try would write into the chat of a real person every five minutes.
