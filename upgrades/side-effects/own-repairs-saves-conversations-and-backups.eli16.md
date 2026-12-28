# Own repairs come as drafts, and saves, conversations and backups keep what they should

**Change class:** correction — corrects: observed: for a fault of our own code the feedback fixer would open an ordinary pull request and lay it before the owner, one automatic save of an agent folder had taken along old copies of the settings, replies between agents started over when the transcript was in a different account folder, and no backup held the projects, promises, tasks or open notices of an agent — surface: the feedback fixer with its pull requests and the morning list, the two Git saves of an agent folder with their status, agent conversations, and the backup an agent makes and restores

These four small changes are tested together.

When your agent repairs a fault in its own code, it hands the repair in as a draft. The draft goes through the usual review of changes, and you are not asked about each one. It starts no repair from reports of other people until it can ask for their permission.

If your agent keeps its folder in Git, its files are saved there again and again. Now the save looks inside first. A file with a recognizable key stays on your machine, untouched, and the status of the save says which one it is. You need to do nothing for it.

When one agent replies to another, it can now pick up the conversation even if a different account handles the reply on the same computer. If the saved conversation is not available, it uses recent messages from that conversation. You do not need to change any settings.

Until now a backup of your agent did not hold your projects, what your agent has promised you, its task list, or its open notices. Now they are in every backup, and in the nightly copy on a second computer if you have one. If you ever restore one, restart the agent right away.

To undo all four, revert the change.

## The fixer hands in repairs of our own faults as drafts and asks the owner nothing

The fixer can repair faults that our own server noticed in our own code. It would have handed in such a repair like a repair of a reported problem: ready to merge, with a question to the owner in the morning.

That question is not needed. A repair of our own code is read and tested like every other change before it lands. So the fixer now hands it in as a draft. A draft cannot be merged by accident. The other changes and this one then go the same way, and the fixer itself never merges it.

When somebody else lands the draft, the fixer notices it and waits for the release, and then it watches whether the fault comes back. Often the repair lands together with others and its own draft is then simply closed. So the fixer looks whether the tests of the draft are in our code now. If they are not, the attempt has ended, and the same fault is offered again after a week at the earliest. Before, it would have told the owner that something was merged without approval, and would have waited for that approval.

One more door is closed. The fixer can also work on reports from people. It does not yet ask whether they agreed that their words are read and repeated in public. Until it does, it refuses to start such work and says why.

For example, think of a mechanic in a workshop. The mechanic puts the repaired part on the bench for the usual inspection, and does not call the customer about every screw.

To undo the change, revert it.

## Both Git saves of an agent folder leave out a file that holds a key

An agent can keep its folder in Git. The server then saves the changed files by itself every now and then and sends them to the place where the other machines fetch them. That is useful, because no machine is alone with its notes.

Some files must never go there, for example the settings with the keys. The save knows these files by their place and leaves them out. But a key does not always stay in its place. Somebody writes it into a note to try something. Or an old copy of the settings gets another name. Then the save took it along, because it only looked at the name and never inside.

A key that lies in a Git history is hard to get out again. Whoever may read the history can read the key.

Now the save looks inside before it commits. Many keys have a form that cannot be mistaken, for example a fixed beginning and a fixed length. If a file holds something like that, it stays out of this save. It is not changed and not deleted, it simply stays where it is. All other files are saved as always.

So that nobody wonders where the file has gone, the server writes one line about it, and the status of the save names the file and the kind of key. The key itself is never written down. As soon as it is out of the file, the file goes with the next save.

It is like the check at the door of a library: the books go out, and only the one with the house key in it is put aside, with a note that says why.

To undo the change, revert it.

## Keep an agent conversation together when its account changes

Imagine one agent asks another to check a plan. The first answer arrives, and the agent asks a follow-up question. In between, the computer switches which account will handle the work. The earlier conversation is still on that computer, but the new account might be looking in another folder. Previously the worker could start over and spend time reading recent messages to catch up. Now the computer checks for the saved conversation before launching the worker. When it can use that conversation, the worker receives the new question without a second copy of the history. When it cannot, the worker starts once with the recent history available to the thread. If the message and recent history together would be too large, only the new message goes to the worker. The worker may then need to ask for a detail from the earlier discussion. Once a worker starts, the computer does not launch a second one to retry the question.

To undo the change, revert it.

## A backup now holds projects, promises, tasks and open notices

Your agent can make a backup: when you or the agent ask for one, before every restore, and once a night if you have a second computer. It held who the agent is, whom it knows, and its jobs. It did not hold what the agent is working on: the projects, what it has promised you, its task list, and the notices still open. If those files were damaged or deleted, no backup could bring them back.

Now these four are in every backup, and so they are also in the copy that goes to a second computer at night if you have one. If you have only one computer, the backup lies on its disk: it helps when files are damaged or deleted, not when the disk itself breaks.

One thing had to be solved with it. Several computers of one agent tell each other what was promised, and each remembers how far it has read. A list that comes back from a backup is a little older. Another computer would have thought it already knew everything, and would have missed the next promises. So a restored list now counts as a new one, and everybody reads it from the beginning.

After a restore the agent must be restarted at once, because a running agent still holds the newer state in its memory and would write over what was brought back. The answer to the restore now says so.

To undo the change, revert it.
