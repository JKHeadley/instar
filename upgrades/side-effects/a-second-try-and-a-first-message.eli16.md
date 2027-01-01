# Windows remote desktop tries again, and a first message to Codex is seen as read

**Change class:** correction — corrects: observed: If the Windows desktop helper failed to start once, remote desktop could stay off until the server restarted.; Where the server reads in the transcript of Codex whether a message was taken in, the next message of a conversation could wait up to fifteen minutes behind one that was already answered. It was seen in a trial with invented people. — surface: the start of the Windows desktop helper and the handing over of messages to a Codex conversation

These two small changes share no file and are tested together.

Somebody rings at a door, and nobody opens at once. Until now the visitor went home and came back only the next day. Now they listen for steps first, ring again after two seconds and once more after six. If somebody is already at the door, they do not ring again. After three tries they write down why nobody came.

Somebody keeps a bookmark in a thick diary to see which questions have been answered. The bookmark was put in only at the second question, behind the first one. So the first question looked unanswered for ever, and the next ones waited behind it. Now the bookmark goes in at the first page, and both answers are found.

To undo both, revert the change.

## Windows remote desktop can recover after a failed start

If you use remote desktop on Windows, a short delay while Windows starts its helper could keep you from connecting until the next server restart.

The installer now waits briefly and asks the helper whether it is there. A late answer can save a restart. Even a reply that says the screen is locked tells the installer to stop trying.

If the installer confirms the start but the helper is still silent, the server leaves remote desktop enabled so the helper can answer later, for example after sign-in. You still need a live connection to use the desktop.

If nobody answers and no start was confirmed, remote desktop stays off until the next server restart, as before. The reason of the last failed try stays in the record, so the cause can be found.

To undo the change, revert it.

## The first message of a Codex conversation no longer holds up the next ones

An agent can run on Codex. When you write to it, the server types your message into the session. Then it looks into the transcript, the file in which Codex writes down what happened, to see that the message was read and answered. Only then is the message done.

The server does not read the whole transcript each time. It remembers the place up to which it has read and goes on from there.

The fault was in how this place is set at the start of a conversation. The very first message creates the transcript, so the server can tie the message to the file only a few seconds later. If you wrote a second message in those seconds, the second one was tied first. It set the place to the end of the file. The first message and its answer stood before that place, and nobody ever looked there.

So the first message counted as unanswered, although the answer had been on your screen for a long time. Messages that followed could be held back behind it, for up to fifteen minutes. This was seen in a trial with invented people.

Now the server ties the first message before a second one may set the place. It then reads from the beginning, sees both answers, and nothing is held back.

A second small repair belongs to it. While the server runs, a person's message does not have to wait for an unread one. The server types it as soon as the input line has been empty for two seconds. It knew the time of the last typing only from memory, so after a restart it waited the full time. The time also stands in the record of the message, and now the server takes it from there.

Nothing is typed twice, and nothing is typed over a text that still stands in the input line. Nothing changes on your screen. To undo the change, revert it.
