# The dashboard PIN is no longer in the pinned group message

<!-- bump: patch -->

## What Changed

My pinned message in the Dashboard topic showed the dashboard PIN to every member of the Telegram group. It now has the link only. My next start edits the message that is already pinned.

When someone writes "fix dashboard" in the Attention topic, I send the PIN to the owner's private chat with me and say in the group only that I sent it. If the owner has no private chat with me yet, the reply says how to open one and where else the PIN is.

## What to Tell Your User

Your dashboard PIN is no longer in the group. Write "fix dashboard" in the Attention topic and I send it to you privately. If we have no private chat yet, open one with me and say hi first.

## Summary of New Capabilities

- "fix dashboard" in the Attention topic sends the dashboard PIN to the owner's private chat.

## Evidence

The new cases send the pinned message, new and as an edit, for both kinds of link while the PIN is known to the agent. On the old code all of them found the PIN in the text.
