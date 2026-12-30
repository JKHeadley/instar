# Chats listed at once and kept in groups, and three tests with their own clock

**Change class:** capability — ladder: not applicable: every group and every placing can be taken back, no chat is moved by a group and the place the owner chose always wins, and the other two are a repair and a change of tests

These four small changes are tested together.

Conversations now lists your chats also while one of your machines is off, and the phone and Mac apps show them under their projects. Before, there was no list until all machines had answered. On the web the list is under All; the first view shows your groups and says so when there are none. If you make a group in the meantime, it is saved, and the page tells you that it is not shown yet.

Your agent can now keep chats that belong together in a group, without calling them a project. You see the group under its own name in Conversations, on the web and in the apps. If you put a chat somewhere yourself, your choice wins over the group. When a project ends, its chats can stay together as a group. Your agent can take a group back, and the chats stay where they are.

When your agent opens a new chat for something that lives in a group, it can put the chat there at once, as it already does for a project. You find it with the other chats of the group. If you put a chat somewhere yourself, your choice wins. Your agent can take back what it placed, and nothing else in your list moves.

Three tests wrote records with a fixed date. The agent drops old records on purpose, so from a certain day on these tests would have failed although nothing is wrong, and no change could have landed. They now bring their own clock and pass today as well as 60 days ahead.

To undo all four, revert the change.

## Conversations lists the chats without waiting for every machine

Suppose you open Conversations to see your projects and the chats in them. Until now the page first asked a record that all your machines keep together. That record opens only when every machine that signed it answers. If your laptop was closed, the list did not come. The same machine had a list of your projects and their chats all along, but the page did not use it.

Now the page and the apps get the list and the tree from your projects while the shared record is not ready. The apps show each project with its chats. The page on the web opens with the groups; as long as there is none, it says so and leads you to the list of all chats. The form of the answers is the same as before, so the apps need no update. A chat that a person may not see leaves no trace: no name, no number and no gap.

If you make a group of your own during that time, it is kept. The page says that it is saved and not shown yet. If a machine already holds groups you made and is still opening them, the page says that they are still loading.

There is also a new setting. It lets the shared record rest on a machine that holds none of it, so that this machine stops asking the others. It is off unless someone sets it. A machine that already holds a part of the record ignores it and goes on as before.

Eight checks fail on the code before the change, exactly the ones that were planned. Five of them show the old fault. The other three cannot run without the change; no proof of the old fault.

To undo the change, revert it.

## Chats that belong together stand in a group without being a project

Suppose you talk with your agent about a trip in three different chats. They belong together, but the trip is no project with a goal and a plan. Until now such chats stood in the list one by one. Only a project could hold chats together.

Now your agent can make a group. It gives the group a name and says which chats belong to it. You see the group under that name in Conversations, on the web and in the apps. It never carries the word project.

There is a second way to make one. The agent names a single chat, and the group is that chat with everything that stands under it. This helps when a project ends. While it is a project, you see the project. When it has ended, you see a group with the same chats. If it becomes a project again, you see the project again. No chat is moved.

Your own choice counts more than the agent’s. If you put a chat under a project, it leaves a group that lists it. A person who may see fewer than two chats of a group sees nothing of it, not even its name. The agent can take a group back at any time, and the chats stay where they are.

Seven checks fail on the code before the change, exactly the ones that were planned. One of them shows the old fault. The other six cannot run without the change; no proof of the old fault.

To undo the change, revert it.

## A new chat can be placed under a group

Suppose you had a project for your garden. The project has ended, but its chats stay together as a group. Some weeks later you ask your agent about new seeds, and it opens a new chat for that. The chat belongs to the garden. Until now your agent could not put it there, because it could place a chat only under a project.

A group may become a project later. Chats should therefore keep their place whichever of the two it is at the moment.

Now the agent can place the new chat in the group, right after it opens it. If the group becomes a project again, the chat is already in the right place.

Everything else stays as it was. If you put a chat somewhere yourself, your choice wins, and the agent does not move it. A chat that may not be shown is no place for another one. The agent can take back one chat or everything it placed together. If the group has been taken back, the placing is refused with its reason, and the chat stays where it was.

One kind of group takes no chat this way: a group that is only a list of chats. It has no chat that the new one could stand under.

Two checks fail on the code before the change, exactly the ones that were planned. Both show the old fault: there the group is still refused as a place.

To undo the change, revert it.

## Three tests bring their own clock

Some parts of the agent keep their records for a certain time and then drop them: readings for 90 days, finished sign-in repairs for 180 days. The tests for these parts write a record with a fixed date and then check that it can be read.

That works until the fixed date is too old. From that day on the agent drops the record, exactly as it should, and the test fails although nothing is wrong. Because every change has to pass all tests, nothing can land any more until somebody has repaired the test. This happened with another test on 29 December 2026.

To find the next ones in time, all tests were run with a clock that was 60 days ahead. Three test files failed for this reason. They would have failed for real on 31 January, about 2 February and on 28 February.

The three tests now hand over their own clock, or take a day close to today. They check the same things as before and pass today as well as 60 days ahead. Nothing changes in the agent.
