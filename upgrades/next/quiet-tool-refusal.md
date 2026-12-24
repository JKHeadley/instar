# A tool call no longer starts an approval message

<!-- bump: patch -->

## What Changed

When a tool call needs an approval and the owner has not turned on approvals in the chat, the server refuses the call to the session that made it. It saves no request and sends the owner nothing.

## What to Tell Your User

You no longer get a message asking you to copy back a sentence because I tried a tool. I tell you in our conversation when I need something from you. If you have already turned on approvals, your cards arrive as before.

## Summary of New Capabilities

None. A request you ask me to raise still starts the one-time acceptance.

## Evidence

On 22 and 23 December five tool calls on one agent each opened a request. The first sent its owner the acceptance message. The other four fell inside the daily limit for that message.
