# Pages show what arrived, a message takes only its own files, and the feedback review goes on

**Change class:** correction — corrects: observed: on 25 December 2026, in a trial with made-up documents, a decision that had arrived was not shown because the other list failed; on 25 December 2026, in a trial with dummy files, a file added after Send went out with the message before it; on 25 December 2026, in a trial with made-up answers, a notice that had arrived was not shown because the push choices could not be read; on 25 December 2026 eight feedback review runs in a row failed because every account was over 75 percent of its week, and the retries between them counted as success — surface: the page Documents and the text box of an open session on the page Sessions and the page Notifications and the review of feedback reports

These four small changes share no file and are tested together.

If the list of documents could not be read, the page also hid the documents that wait for your decision. They are now shown. If the page could not check for decisions, it says so. "No documents yet." stands there only when the list was really read.

If you added a file while a message to a session was still uploading, it went out with that message. It now waits for the next one. A message with files is sent only once, also with the keyboard. While files upload, the text box is locked, and a file can no longer be taken out after Send.

If your push choices could not be read, the page Notifications also hid your notices, and the other way round. The half that arrived is now shown. For the other half the page says that it could not be read, and why.

A model that reviews feedback reports may borrow only a subscription account that is not yet used up. The limit was 75 percent of the week. In a busy week no account was under it, and the review stopped. The limit is now 95 percent, and a run that is held up says so instead of counting as a success.

To undo all four, revert the change.

## The Documents page shows a waiting decision even when the list fails

The Documents page shows longer writing you can comment on. Some documents ask you to decide something. Those stand at the top.

The page asks the server two questions: which documents are there, and which of them wait for your decision. If the first answer did not come, the page gave up and showed nothing, although the second answer had arrived. It is like a letter carrier who takes an urgent letter back because the newspaper is missing. And if the second answer did not come, the page said nothing about it, as if nothing waited. This was found by a trial on 25 December 2026. Nobody has reported it.

Now each answer counts for itself. A decision that arrived is shown. What could not be read is said, with the reason: "Couldn't check whether a document waits for your decision". The words "No documents yet." stand there only when the list was really read.

Who may see a document or decide does not change.

To undo the change, revert it.

## A message to a session takes only its own files along and is sent once

On the Sessions page you can write to a running session and attach files. When you tap Send, the page first uploads the files and then sends the message.

That takes a moment, and in that moment the page did not keep things apart. It was like a parcel that stays open on the counter: whatever you put down next to it was packed as well. A file added after Send went out with the first message. Pressing Ctrl and Enter could send the same message twice. Text typed meanwhile was gone. This was found by trials on 25 December 2026. Nobody has reported it.

Now the parcel is closed when you tap Send. Its files leave the tray, and a file added later waits for the next message. Until the upload is over the text box is locked and a second Send does nothing. If an upload fails, or a file cannot be read, your text and your files come back in the old order.

Two things to know. Once you have tapped Send, a file can no longer be taken out of that message. And there is still no time limit for an upload: if one never ends, the text box stays locked. The text can still be copied.

To undo the change, revert it.

## The Notifications page shows the half that arrived when the other one fails

The Notifications page has two halves. At the top are the notices the agent kept for you. Under them you choose which kinds should be sent to your phone.

The page asked for both halves together and gave up when one did not come. It is like a waiter who takes the soup back to the kitchen because the bread is missing. If your choices could not be read, the notices were hidden, although they had arrived. If the notices could not be read, you could not change your choices. This was found by a trial on 25 December 2026. Nobody has reported it.

Now each half stands for itself. What arrived is shown and can be used. For the other half the page says what it couldn't read, and why. It does not guess: no number of unread notices if they were not read, and no switches if the choices are not known. Without the choices the kind of a notice is not known either, so it is called "Automated notice".

If you are signed out, or if notifications are switched off, the page shows one sentence, as before.

To undo the change, revert it.

## The feedback review goes on until an account reaches 95 percent

Agents send in reports when something is broken or could be better. A program sorts the reports into groups, and a model then looks at each group and decides whether it is ready to be worked on. For that look the program borrows one of the subscription accounts of the machine.

An account has a weekly allowance. The program refused every account that had used 75 percent of it or more. That was meant as a reserve for other work. But in a busy week all accounts pass 75 percent, and then the review stopped completely, although some of the allowance could still be used and would soon have expired. That happened on December 25. Two days before, it stopped for the same reason, because the one account chosen by name had passed the limit.

Now the limit is 95 percent. The program still reads the live usage before every call, still takes the account with the most room of those it has just read, and still makes only a fixed number of calls a day.

There was a second fault. When no account is accepted, the waiting groups are put back for fifteen minutes. The program was started again after about a minute, found nothing due, and reported that all was well. Anybody who looked at the list saw a failure followed by a success and thought the fault was gone. Now such a run says that it was held up, until a run has really asked for an account again.

No report was lost at any time. They only waited longer.
