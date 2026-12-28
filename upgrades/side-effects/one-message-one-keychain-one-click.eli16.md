# One message for a pairing, one keychain for a check, and a closed popup is no failure

**Change class:** correction — corrects: observed: one pairing sent three messages within one minute, a Mac password prompt blocked unattended work for over three hours, and a sign-in step was reported as failed because its popup had closed itself — surface: pairing messages, routine Claude login checks and assisted sign-in

These three small changes share no file and are tested together.

When two agents are paired, the person taps Approve and waits. Each step in between came as a new message with its own notification, and the result was hard to find. Now one message shows how far the pairing is, and only the result comes as a new one.

A Mac can have several keychains. When Instar checked the Claude usage, it searched all of them, and that can bring up a password prompt for a locked one that has nothing to do with it. Such a prompt held up work for hours. Now these checks ask only the login keychain.

Some sign-in windows close themselves as soon as the button is clicked. The browser then never answers the click, and the step was reported as failed although it was done. Now the program looks once whether that window is gone and the main page is still there, and goes on.

To undo all three, revert the change.

## The steps of a pairing are one message that is brought up to date

When two agents are paired, the person taps Approve and then waits for a result. In between, the agent reported each step: approved, the other agent reached, the approval received, the other side finished. Every step was a new message with its own notification.

Each of these messages is out of date as soon as the next one arrives. They push the conversation away and hide the one message that counts: connected, or not connected and why.

Now the steps of one pairing share one message. The agent changes its text when something moves. A question for the person, the result, a refusal, a timeout and an invite that ran out still come as new messages, because they need attention.

A step is not lost because an edit fails. When the message was deleted or cannot be changed, the step is sent as a new message, as it is today. The agent changes only a message it sent itself, in the chat it was sent to. There is one exception: if the invite is forwarded again, a step that was still on its way is left out, because the new question replaces it, and the buttons of the older question no longer work.

To undo the change, revert it.

## Routine Claude checks use the login keychain on Mac

When Instar checks Claude usage on a Mac, it looks for the saved sign-in. A Mac can have several keychains. Searching all of them can bring up a password prompt for an unrelated locked keychain. A prompt held up work on one Mac for hours. The logs did not tell us which program started it.

Instar now asks the login keychain directly for routine Claude checks. If the first lookup misses, it tries the older way of finding the item inside that same keychain. If neither finds it, the usage check has no reading. The installer quietly skips a missing entry.

If you use the standard login keychain, you need do nothing. A sign-in saved only in another keychain may no longer appear in account discovery or usage checks. A renewal still writes to the default keychain. If you changed that default, the read and write may go to different places.

This update leaves your keychains, signing settings and saved entries in place. Other programs can still ask for a password.

To undo the change, revert it.

## A click that closes its own sign-in window counts as made

When an account has to be signed in again, the agent can press the buttons in a browser window. Some sign-ins open a second, small window for it. You choose the account there, and the small window closes by itself. That is how it should be.

The agent asks the browser to press a button and waits for the answer: pressed. But when the small window closes on that very press, there is nobody left to answer. The agent took the silence for a failure. It then looked for another way to send the form, in a window that no longer existed, and gave up. The sign-in had gone through all the same.

Now the agent looks once more before it judges. Is the small window gone, and is the big one still there? Then the press was made, and it goes on. If the whole browser is gone, or the small window is still open, or the list of windows cannot be read, it stays a failure.

The agent never presses a second time. It also sends a form without its button only when there really is no button. Before, any fault led there.
