# Your agent can see which Telegram message you answered

## What Changed

When Telegram replies go straight through the forwarding service, the agent can see a short quote from its own earlier text or caption. The words of the reply stay separate.

## What to Tell Your User

Use the normal Reply button. If your message had to wait before delivery, you may still need to say which question you meant.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 3 December described a reply that reached the conversation without the earlier words needed to understand it. Two cases are expected to fail without the change. The first checks that the forwarding service sends the earlier message number and a quote from the same bot. The second checks that the server keeps at most 300 characters from a verified reply and drops the quote when verification or a valid reply number is missing. Separate checks cover a reply to another person and a message that is not a reply.
