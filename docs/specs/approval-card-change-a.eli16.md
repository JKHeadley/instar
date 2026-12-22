# Tool Approval Requests Reach the Owner's Chat During Setup

**Change class:** correction — corrects: observed: during app-approval setup a tool's approval request was refused as no-approver before the owner's chat was tried, and cards showed raw JSON — surface: approval cards (owner chat, dashboard)

## What this is

When the agent wants to use a tool that needs the owner's yes, it sends an approval card. The owner answers by typing a short reply.

## What went wrong

If a phone was paired but app approvals were not switched on yet, the request was refused before the owner's private chat was tried. The owner never saw it and could not say yes. When a card did arrive, it showed the tool's raw code, which was hard to read.

## What changes

During setup, a tool request goes to the owner's private chat when an adapter is configured. Without one, a new tool request is refused. The private chat card now says in one plain sentence what the agent wants to do, for example "Send a message to Luna's agent." Two messages to the same person can have the same description. Match the six-character code on the card to the one beside the dashboard request. Open "Show the exact request" to read the full details before deciding. The owner still approves by typing the reply, exactly as before.

## How to undo it

Wait for pending chat requests to finish or expire before reverting. Older versions can show full details in chat again. The iPhone and Mac app keep their existing detailed view throughout.

## What to decide

No action is needed from the owner.
