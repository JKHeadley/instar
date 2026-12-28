# A tap sums up new messages, lost devices can be reported, and a failed check shows

**Change class:** capability — ladder: not applicable: in one member the reader asks for a summary with one tap, in one the local administrator confirms each report on the Mac, and one shows that a check failed, while nothing is decided and no access changes

These three small changes are tested together.

When you come back to a conversation on your dashboard, tap "Catch me up": two or three sentences tell you what is new and what is still open.

If you lose your phone or other approving devices, the administrator of the Mac that runs your agent can report it there in Terminal, and withdraw the report later.

When your agent cannot check one of your projects, the project page now says so and gives the reason. The check is tried again by itself after half an hour.

To undo all three, revert the change.

## Catch me up: a short summary of the new messages, on tap

You were in the garden all afternoon. On the kitchen table lies a pile of notes from the others. A slip on top says: “Seven new notes.” That is good to know, but what is in them?

Until now you had two choices. You could read all seven, or leave them.

Now there is a small button under the slip: “Catch me up.” You tap it, and somebody reads exactly these seven notes and tells you in two or three sentences: “The frames are ready and the soil is here. Still open: beans or tomatoes?” Then you know whether you have to answer now or can wash your hands first.

It only happens when you ask. The notes stay where they are, and nobody ticks them off for you. The one who reads them follows no order written on a note; the task is only to say what is in it.

Sometimes it does not work: the pile is too high, there is a photo in it, or nobody has time to read. Then you are told exactly that and get no half answer. You can still go straight to the first new note, as before.

To undo the change, revert it.

## Report lost devices from a Mac

The administrator who owns the agent’s files can open Terminal on the Mac and run `instar device-loss report`. Your Mac may show “osascript” because Instar uses that macOS tool to request confirmation. Cancel if you did not start the command or the reason differs. The report records the time and queues a notice for the existing alerts topic. Reporting again keeps the original time. A chat message cannot make that report.

Run `instar device-loss status` on the same Mac to see which computers still need to confirm receipt. A sleeping computer can catch up when it connects again. A pending receipt means that delivery remains unconfirmed. The report stays local if the server is stopped. A server without its alerts channel keeps the notice pending.

If the devices turn up, run `instar device-loss withdraw` on that Mac and confirm again. The withdrawal has its own notice. Computers that missed both events receive them in order. Reporting and withdrawing leave all permissions, pairings and existing sign-ins unchanged.

To undo the change, revert it.

## A progress check that could not be made is on record

Your agent looks at each of your projects once a day and writes down what it saw. Sometimes it cannot look: a file cannot be read, or an answer does not come. Then it should write: I could not look today.

It did write that, but on a form with one box filled in wrongly. The drawer where the notes are kept takes only forms with every box filled in properly, so it handed the note back, each time, without a word to anyone. The page that shows you your projects had a sentence ready for this case. It waited for a note that never came.

Now the box is filled in with a mark that means: nothing was read. The note stays in the drawer, and the page can say its sentence.

Such a note is never mistaken for a real look. What your agent saw last still counts, it simply tries again half an hour later. Only when it has not been able to look for a whole day does the page stop saying that the project is moving, because by then nobody knows.

Nothing is started or stopped because of such a note, and you get no extra message.

To undo the change, revert it.
