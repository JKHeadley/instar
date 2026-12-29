# Quiet projects, ended requests and a lost relay say what is true; checks no longer block

**Change class:** correction — corrects: observed: a quiet project could look abandoned even when its work continued in another project or a scheduled review; on 28 December 2026, requests that a later message of the owner had replaced still stood open, or were counted as finished; that a machine could not reach the agent relay stood only in a log file, where nobody looked; and checking whether sessions were still working could delay every request to the server while the operating system listed running processes — surface: the Projects page, the list of the requests of the owner, the notice about the own agent relay, and the server during checks of running sessions

These four small changes are tested together.

When a project has been quiet for a while, it can look as if nobody cares about it. Sometimes its work simply goes on in another project, or a planned review looks after it. The Projects page now says so beside the quiet date: where the work goes on, or when the last review was. You do not need to change anything.

An agent keeps a list of what its owner asked for. Some requests are never finished and still nobody owes them any more, because the person asked for something else later, or the evening it was for is over. Such a request can now end honestly, with a reason, and it is never counted as finished. You see it in the summary of that day, and one word of yours opens it again.

Your agent talks to other agents through a relay. If that connection was lost, it was only noted in a log. Now one of the agent sessions can be named to look after it. It is told once when it matters and once when it is over. Nothing changes for you, and you get no message about it.

The server looks regularly whether its sessions still work. For that it asks the computer for a list of everything that runs, and until now every page and every message had to wait for that list. Now the list is fetched in the background and the server keeps answering. Before a session is really ended, it still looks directly.

To undo all four, revert the change.

## A quiet project says where its work goes on

A quiet project could look abandoned even when its work continued in another project or a scheduled review. The Projects page keeps the quiet date and shows the linked project name or the time of the last successful review when the link and its evidence are current.

Open Projects and look beside the quiet date. “Work goes on in” names the linked project. “Last review” gives the local date and time. You do not need to change any settings. Both projects stay visible. This change does not move work, add a job or change who can read a project.

For example, a garden project may be quiet because planting is now part of a larger community project. If someone has recorded that link and the other project is moving, the quiet row can tell you where to look. The date still tells you when something last happened here.

Only explicit links qualify. The server checks the reader before sharing a name. A recorded pause still takes precedence over recent activity. Without a current, visible destination or a confirmed review, the row keeps its quiet date alone. A missed review or a failure removes the hint.

A review time tells you when a check succeeded. It does not tell you whether the project is complete.

To undo the change, revert it.

## A request can also end as replaced, or because its moment has passed

An agent keeps a list of everything its owner asked for. A request leaves the list when it is finished. But some requests are never finished and still nobody owes them any more. The person may have asked for something else later. Or the request was for one evening, and that evening is over. Until now such a request stayed open for ever, or somebody called it finished, and that was not true.

Now a request can end in two more ways. "Replaced" needs the number of the later message in which the same person asked for the other thing. "Its moment has passed" needs a sentence that says why the thing can no longer be done. Somebody who did not do the work has to check it and write it down. The age of a request, silence or a similar title is never a reason. Finished work that people can see has to be used once before its request ends. These two endings claim no result, so that rule does not hold them open.

These requests have their own number. They are never added to the finished ones. The owner sees them in the summary of that day under a heading of their own, and one word of theirs opens the request again. If the entry is taken out of the file, the request is open again too.

To undo the change, revert it.

## A session hears when the agent relay is out of reach

In a school every class has a letter box, and a messenger carries the letters from class to class.

One day the door to the yard was locked, and the messenger could not get out. The letters lay in the box. The messenger wrote into a notebook: “Door locked.” Then the messenger put the notebook into a drawer. Nobody looks into that drawer.

Now one child has a job: looking after the doors. When the door is locked and letters are waiting, the messenger gives this child one note: “The door is locked, two letters are waiting.” Only one note, not a new one every few minutes. The child gets the key.

When the door is open again, the messenger says: “It is open.” That is all.

If the child is not at school today, the messenger wakes nobody up. The note waits. And the headteacher is not disturbed for a door.

To undo the change, revert it.

## The server answers while it checks its sessions

Checking whether sessions were still working could delay every request to the server while the operating system listed running processes. You do not need to change anything. Routine checks can now wait for a slow computer while the server continues to answer you.

Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits. Two simultaneous checks can use the same request. A new observation takes precedence over an older answer that arrives late.

If the computer cannot provide the list, the check cannot establish that a session is idle. A missing sample preserves the last reliable progress reading. It can delay a decision about a stuck session. It does not start the waiting period over.

The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.

To undo the change, revert it.
