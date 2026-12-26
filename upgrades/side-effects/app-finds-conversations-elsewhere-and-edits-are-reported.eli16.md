# The app finds conversations on your other computers, and abandoned edits are reported

**Change class:** correction — corrects: observed: on 26 December 2026 the conversation list and the search of the app named computers as not answering although they were running; on 26 December 2026 the watcher for abandoned edits read every one of the work copies as still in use, while 48 copies held edits that nobody had touched for more than two hours; of 39 flags from 14 to 26 December 2026 that said an agent had claimed work it did not do, 36 were wrong — surface: the conversation list, the search and the reading of a conversation in the app and the watcher for abandoned edits and the check that compares what an agent says it has done with the steps of the same turn

These three small changes share no file and are tested together.

The app shows one list of conversations, no matter on which of your computers they are kept. For three questions the computers did not accept each other, so the app said that running computers did not answer. Now the asking computer signs these questions, as most other pages already do.

Your agent does each change in its own copy of the code. If a session ends in the middle, half-finished edits stay there and nobody knows about them. The watcher for this could never report anything. Now it looks once an hour and tells a session you name, once for each find.

A small check looks whether your agent really did what it says. It sees only one turn. If the work was done a turn earlier, it called the sentence false, and that was mostly wrong. Now it says that it does not know.

To undo all three, revert the change.

## The app finds and opens conversations that are kept on another computer

You can run your agent on several computers. The app shows you one list of conversations, no matter where they are kept. To do that, the computer the app talks to asks the others.

For three of these questions it introduced itself with its own key. But each computer has its own key, and the others do not know it. So they said no. The app then told you that these computers did not answer, although they were running. A conversation that is kept only there was missing in the list, and the search did not find it.

There is a better way that most other pages already use: the asking computer signs its question, and the other one checks the signature. These three questions now go that way too. If a signed question is refused, it is not asked again with the key.

Two things stay as they were. A team member sees only what is kept on this computer. And a conversation you have deleted stays deleted, even if another computer has not heard of it yet. While you update your computers one after the other, one that is still on the old version is shown as not answering for these three questions.

To undo the change, revert it.

## Edits that a session left behind are reported again

Your agent does each change in its own copy of the code. If a session ends in the middle, because the computer restarts or an account runs out, the half-finished edits stay in that copy. Nobody loses them, but nobody knows about them either.

There was a watcher for this. It looked at every copy and asked whether somebody was still using it. The answer needs a preparation that only another part of the program did, and without it the answer is always yes. So the watcher has never been able to report anything.

Now it prepares its look itself. Five minutes after a start and then once an hour it goes through the copies in the background. Edits that nobody has touched for at least twelve hours are named in one message to a session you choose. Older ones than three days are only counted, because old copies are cleaned up on another road.

The watcher writes down that it has reported something only when the message has been taken. If that fails, it tries again an hour later. It never changes, saves or deletes anything in a copy.

To undo the change, revert it.

## A missing record no longer counts as a false claim

Your agent has a check that compares its words with its deeds. When it writes that something was pushed or deployed, the check looks for that step in the same turn.

If the step was not there, the check wrote down that the agent had claimed something false. But there are many honest reasons for a missing step. The work was done one turn earlier. Or it was done with a tool the check does not know. Or the words did not match closely enough. Thirty-nine of these flags were read one by one, and thirty-six of them were wrong.

Now the check says what it really knows. A matching step confirms the claim. No matching step means unknown. If one message contains two claims and only one of them is confirmed, the record shows the other one, so that nothing is covered up.

The wish behind this check stays open: that what an agent says is compared with the facts. A search for the facts at the moment of writing helps more than a flag afterwards, and that is being tried separately.

To undo the change, revert it.
