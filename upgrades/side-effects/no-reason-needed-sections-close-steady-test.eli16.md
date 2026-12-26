# Declining needs no written reason, sections of conversations close, and a release test is steady

**Change class:** correction — corrects: observed: on 26 December 2026 the decline form for a permission request stopped at an empty field with the words A short reason is needed to decline, shown in Chrome with a made-up request; on 26 December 2026, in Chrome with made-up chats, the section Projects on the page of conversations could not be closed, and a project with one conversation took two taps; on 26 December 2026 a full test run was red in the release test although the change under test had no part in it: a copy of a small repository met a lock file that git had just removed — surface: the decline step for permission requests on both dashboards, the PIN route and the phone route and the list of conversations in the dashboard, on phone and computer and the test of saving and sending a release

These three small changes share no file and are tested together.

When an agent asks for permission, you can approve or decline. Declining used to need a written reason, and an empty field was refused. Now the reason is optional. You still prove with your PIN, or with your confirmation on the phone, that it is you. The agent still waits an hour before it may ask for the same thing again. The iPhone and Mac apps follow in their own next versions.

The page of conversations sorts your chats under the headings Projects and Groups. Now each heading is a button that closes and opens its section, and your browser remembers it. A closed heading still shows what is unread and whether a project inside is stuck or needs you. A project with one single chat is no longer a folder around it: the row is the chat, and one tap opens it.

One test makes small git repositories and copies them. Git tidies up by itself in the background and puts a lock file there for a moment. If the copy met it, the whole test run was red for nothing. The test now keeps the settings that switch this off.

To undo all three, revert the change.

## Declining a permission request needs no written reason

Sometimes an agent asks for permission, for example to let somebody do one thing for one hour. You can approve or decline. Until now, declining needed a written reason. If the field was empty, the page said that a short reason is needed, and the request stayed open.

Now the field is optional. You can press Decline, prove that it is you, and be done. If you want to explain, you still can, and the agent gets your words.

Nothing about the proof changes. The dashboard still asks for your PIN and the phone still asks for your confirmation. The answer is still written down with the time and the person who decided. The agent still has to wait an hour before it may ask for the same thing again. Declining twice keeps the first record.

The iPhone and Mac apps still ask for a reason until their own next versions.

To undo the change, revert it.

## Sections in the list of conversations close, and a single chat stands for itself

The page of conversations sorts your chats. First come projects, then groups, then everything else. If you have several projects, the list gets long, and on a phone the chats below it are far away.

Now each heading is a button. Press Projects and the section closes; press again and it opens. Your browser remembers it. If something unread is inside, the number stays beside the heading, and if a project inside is stuck or needs you, the heading says that too, so closing hides no news. The chat you are reading stays in the list too.

The second change is about small projects. Until now a project with one single chat was a folder with one thing in it. You opened the folder, then the chat, and the folder only said that one conversation was inside. Now the row is the chat itself. It has its own name, its last message, its unread number and the state of the project, and one tap opens it.

The folder row also carried a link to the project. For a single chat that link has moved to the top of the open chat, where it says Open project.

Projects and groups with two or more chats look and work as before.

To undo the change, revert it.

## The repositories of the release test start no background git maintenance

One of our tests checks how a new release is saved and sent. For that it makes a few small git repositories, and before each case it copies them, so that every case starts from the same state.

Git tidies up by itself. After something is saved, it starts a small helper in the background. The helper puts a lock file into the repository for a moment and takes it away again. If the test copies the repository in exactly that moment, the copy sees the lock file in the list, looks for it, and it is gone. The copy then stops with an error.

That happened on 26 December in a full test run of a change that has nothing to do with it. Such a false alarm costs time: somebody has to read it, find the cause and repeat the run.

We knew this fault already from another test. Since 19 December the shared setup of all tests switches the helper off. But the release test cleared away every git setting before it started, and so it also cleared away this one.

Now it keeps the two settings that switch the helper off. One new case checks that the copied repositories really have it.

To be sure about the cause, we let the helper run beside the copying on purpose: 4 of 348 copies failed, with the same error at the same place. Without the helper, 502 copies all worked.

Nothing changes in the agent itself.
