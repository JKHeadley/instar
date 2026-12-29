# Old chats stand folded, a conversation can wait for a result, and local senders are counted

**Change class:** correction — corrects: observed: on 28 December 2026 old chats the agent had made for itself stood one by one in the open list of the owner, because the only sign that let a chat fold needs an unbroken history, and old chats rarely have one; and on 29 December 2026 the server refused the first preview of a batch of chat places, because one reachable computer ran an older version; and a conversation outside a managed project had to check repeatedly for a result or depend on a later turn to notice it; and ordinary installations could not say which messages between agents on the same machine a check of the sender would refuse — surface: the list of conversations in the apps and the dashboard, the placing of chats under their project, the monitoring of projects, and agents that receive messages on the same machine

These four small changes are tested together.

Old chats that your agent opened for its own work can now stand together in one folded section of your list. A chat comes back by itself as soon as something is written in it, or when you pin it. Nothing is deleted, and the search finds every chat as before.

Your agent can sort your chats under the projects they belong to, even if one of your computers has not been updated yet. If you put a chat somewhere yourself, that always counts.

Suppose your agent is waiting for a change to finish testing. It can now write down which run matters and go on with other work, also when your conversation has no project plan. When there is a result, it comes back to the conversation that asked. You do not need to keep asking.

Agents on the same computer can write to each other. Your agent now counts which of these messages a check of the sender would refuse, and lets every one go on. If you turned the check off, it stays off.

To undo all four, revert the change.

## Old chats of the agent can stand in one folded section

Your agent opens chats for its own work. It asks a helper, tries something out, hands a task on. When that is over, the chat stays in your list. After some months there are many of them, and the chats you want are hard to find.

The list already had a folded section for such chats. But a chat could go there only if it was proven, from its first message on, that no person wrote in it. For an old chat that is rarely possible, because the oldest messages are gone.

Folding is a small thing, so now a smaller proof is enough for it. The agent reads what there is about a chat. If it finds no message of a person, the chat is no project, and no session works in it, it can stand in the folded section.

If something is written there again, the chat comes back into your list by itself. So does a chat you pinned, one with an unread message, and one where a message of a person turns up later on another computer. If something cannot be read, the chat stays where you see it.

Nothing is deleted or closed. You find every chat in the folded section or by search, one tap away.

You do not have to do anything.

To undo the change, revert it.

## Chats can be placed while one computer is still older

Imagine a school with four classrooms. In every classroom hangs the same big plan that shows which club meets under which teacher. One room is the office. Only the office writes on the plan, and the other rooms get a copy of each change.

One day the school buys new plans with one more column. Three rooms have the new plan. The fourth room still has the old one, because its teacher is away and comes back next week.

The office had a careful rule: change nothing as long as a room with an old plan has its door open. So one open door was enough, and no club could be sorted in the whole school for a week.

But what does the old room really do with a change? It pins the note to the wall, whole, and shows the club in the right place. It only cannot read the new column. When the new plan arrives, the room reads the same notes again and knows everything.

So the rule was too careful. Now the office sorts the clubs and says at the end: this one room still has the old plan. Then everybody knows which room shows less for a while.

Two rules stay. If the office cannot find out which rooms there are, it changes nothing. And if the room with the old plan is itself the office, nothing is sorted either, because only the office may write and it does not know the new column.

And if the head teacher has said where a club belongs, that counts, as before.

To undo the change, revert it.

## A conversation can wait for a result

Suppose your agent is waiting for a change to finish testing. It can now write down which run matters and return to other work. It can do this even when your conversation has no project plan. The agent has to choose the item explicitly. It does not look through your conversations for things you might be waiting for.

The regular background check reads the status of that item. If the service is unavailable, the agent leaves the question open and checks again later. When it has a result, it sends an internal message to the conversation that asked. If a work order already brought its own answer, the agent can close the wait without sending the same news again.

The message service can accept an answer while the conversation is busy. Acceptance means the service took responsibility for the message. It cannot tell you whether anyone has read it yet. If the conversation moves between computers during delivery, the answer can appear twice. You do not have to set up a separate project or enable a new notification.

To undo the change, revert it.

## A check of senders on the same machine counts what it would refuse

An agent can now see how a sender check would affect messages from another agent on the same machine. The default check records the result and lets the message continue. If you turned the check off, it stays off. Existing choices to enforce the check still apply.

Imagine that a message reaches the right place but its sender cannot be confirmed. Before deciding whether to stop messages like that, it helps to know how often the check would affect ordinary work. The new default counts what would have happened. The count alone cannot tell you whether a particular message was safe.

This applies to messages passed between agents on the same computer. You can keep an existing setting that disables the check. If you already chose to refuse messages under the check, that choice still applies. Updating the software does not turn an old, unused preference into a new reason to block messages.

To undo the change, revert it.
