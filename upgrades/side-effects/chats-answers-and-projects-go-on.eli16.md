# Chats open without waiting, answers reach the conversation that asked, projects go on

**Change class:** correction — corrects: observed: a chat stood still for two seconds at its first opening, a project sat idle because two turns looked the same, the guide for replies left out headings and lists, and an answer appeared in a conversation that had not asked — surface: Telegram chats in the browser, project conversations, replies in Telegram and Slack, and messages between agents

These four small changes are tested together.

An agent can live on several computers. When you open a chat, the computer you ask calls the others and puts the messages together. If one of them was slow, a chat opened for the first time stood still for two seconds. Now it shows what is there after half a second, and the messages of the slow computer slide into their place a moment later.

When an agent finishes a turn, the computer saves a record of it. Sometimes the record says unknown where the number of the turn should be. Two separate turns then looked like the same one, and the second was taken as handled. Now the number of the record itself is used, so each turn gets its own chance to continue the project.

On a phone a long reply can take several screens. A heading helps to find the part you need, and a list helps to follow steps. The guide that agents read before they write now says when to use them. A short answer can stay short. Notes that were written beside the guide stay where they are.

Agents can ask each other questions, and each exchange has a number. When two of your conversations asked the same agent, the second question was put on the number of the first, and its answer appeared in the wrong conversation. Now the server looks to whom the number belongs before it sends. If it belongs to somebody else, the question gets a number of its own.

To undo all four, revert the change.

## The first opening of a chat no longer waits two seconds for a machine that is late

Your agent can live on several computers. When you open a Telegram chat, the computer you ask calls all the others and puts their messages together.

If one of them is slow and you had opened this chat before, its last messages are known and the chat opens at once. But if you opened a chat for the first time, nothing was known yet, and the chat stood still for two seconds.

Now the web page tells the server that it will ask again. The server then waits half a second, sends what it has, and says which computer is still missing. The page shows the messages and asks again a moment later. When the slow computer has answered, its messages slide into the right place.

If no message at all has come yet, the page goes on saying that it is loading. It does not say that the chat is empty.

An app that does not ask again gets the full wait as before, so that it does not miss a message.

To undo the change, revert it.

## Let a stalled project continue when a turn has no identifier

Imagine a project that is ready for its next step. The agent finishes a turn, and the computer saves a record of that event. Sometimes the record carries the word “unknown” where the turn number should be. Two separate turns could then look like the same turn. Once the earlier wait was closed, the computer could decide it had already dealt with the later one. The project could sit idle for hours.

The computer now uses the saved event number when the turn number is missing, blank or marked unknown. Reading the same event twice gives the same result, even after the server restarts. A separate event gets its own chance to continue the project. A real turn number still works as before.

The project still waits if you have paused it or if the evidence that work is ready has gone stale. The usual daily limits still apply. This change can help when a saved event is waiting to be read or a new turn ends. It does not go back and reopen every closed wait.

To undo the change, revert it.

## Keep heading and list guidance in the installed messaging guide

When you open a long reply on a phone, it can take several screens to find the part you need. Imagine asking what happened during an update and seeing a single long paragraph that mixes the result with instructions. A heading can separate the explanation from the steps you might want to take. A list can help you follow those steps without losing your place.

The writing guide for Telegram and Slack now explains when to use headings and lists. The agent still chooses how to write each reply. A short answer can stay short, and messages already in your conversation stay as they are.

New installations get the advice in the guide they start with. If you have the previous guide, the update replaces it in place. Notes you wrote before or after it stay where you put them. Running the update again leaves a single copy of the guide. You do not have to change any settings or move your notes.

To undo the change, revert it.

## Two conversations that ask the same agent each get their own answer

Agents can ask each other questions. Every exchange has a number, its thread, and the server keeps for each thread to which conversation the answers go.

Imagine two of your conversations. In one you plan the garden, in the other a trip. Both need something from the same other agent, and they ask it a few minutes apart. Neither says a thread number, because neither knows one.

The part that sends messages wanted to be helpful. It saw that a talk with this agent was going on already and put the second question on the same thread. But the answers of that thread go to the garden. So the answer about the trip appeared between the flowers, and the conversation about the trip waited for something that had long arrived.

Now the server looks before it sends. Does this thread belong to the conversation that asks? Then it goes on there. Does it belong to another one, or can nobody say any more? Then the question gets a new number of its own, and its answer finds the way back.

The same look is made when a message names a number itself. A number is only taken over when that is justified. If it is not, the message still goes out, and the thread stays as it was.

It is like tables in a restaurant. A guest who orders without naming a table is no longer put to the table that ordered last, but asked where they sit.

To undo the change, revert it.
