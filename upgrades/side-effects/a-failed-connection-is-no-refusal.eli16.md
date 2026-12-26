# A failed connection is no refusal, and four small things end or speak as they should

**Change class:** correction — corrects: observed: a rate check of a Codex account that could not reach the provider was handed to the judge for locked accounts as a refusal, 96 times between 5 and 22 December 2026, with false notices on 14 and 17 December; the daily note said every day that a key expires in 0 days, although it had expired 86.8 days before, and this key hid every other one, reported on 2 December 2026; found on 14 December 2026 by reading the code: a planned restart sends Ctrl-C and right after it a second signal, and the server log holds shutdowns that were cut in the middle; a notice about a held reply could not be given, and the log said only "TypeError", reported on 20 November 2026; on 12 December 2026 a warning about a failing job was kept for later delivery, the scheduler tried again and the same warning arrived twice — surface: the live rate check of Codex accounts and the judge behind it and the daily note about the connections between machines and the status behind it and the planned restart of the server, for example after an update and the log of the server and the warning about a failing job in its conversation

These five small changes share no file and are tested together.

Your agent checks from time to time how much your Codex accounts may still be used. When a check could not reach the provider, the agent treated that like a refused account and could show a false notice. Now it sees that nobody has refused anything and tries again at the next check.

The machines of your agent use keys that expire after some months, and once a day your agent tells you when one is due. A machine that had been gone for months stood in front of all others there. Now the next key that is due is named, and an expired one is called expired.

When the server is restarted on purpose, for example after an update, it was told to close and in the same moment told to leave at once. It now gets the time to finish closing. Only what is still running after that is ended.

When a reply of your agent is held up, the agent tries to tell you. If this note failed too, its log held a single word such as TypeError. Now the log also names the step at which it failed and, if known, a plain reason such as a refused connection. The text of the error is never written.

You could get the same warning twice when a scheduled job failed and its first warning was delayed. Your agent now checks whether the message service has accepted the warning or is already taking care of sending it.

To undo all five, revert the change.

## A dead line is no refusal

Your agent can use several Codex accounts. From time to time it asks each one: how much may I still use today? Sometimes the provider answers: this account is locked on this computer. That is important, so a judge reads such an answer carefully and decides whether the account must rest for a while.

But sometimes there is no answer at all, because the line is dead. That is like calling a shop and hearing no ring. The shop has not said no. It has not said anything.

The agent mixed the two up. It wrote down "no connection" and handed that note to the judge as if the shop had refused. The judge read it, asked a second judge, and both said: we can not tell from this. An open answer was not kept, so the next dead line started the same thing again. That happened many times, and each time it cost two calls.

Now the agent looks at the note first. If it says only that the call never went out, it writes "not reachable" and tries again at the next check. If the note says anything more, or if the provider really answered, the judge reads it as before. And if the provider says that you must sign in again, the agent still tells that apart, before everything else.

To undo the change, revert it.

## An expired key hides nothing

The machines of your agent talk to each other over a private line. Each of them has a key for it, and every key is valid for some months only. Once a day the agent tells you if a key is about to expire, so that somebody can renew it in time.

It always looked for the key with the earliest date. That sounds right, but an old machine that nobody uses any more has the earliest date of all, and keeps it for ever. So the agent looked at this one every day. It could not say "minus 87 days" and said "expires in 0 days" instead, every day anew.

The worse part is what it did not say. If the key of an important machine was to expire next week, the old one stood in front of it, and nobody was warned.

Now the agent asks two questions. Which key expires next? And has one expired already? A key of this machine that has expired is named every day until somebody renews it, because only this machine can say so. A key of another machine is named for two weeks. After that the machine is most likely gone, and the agent stops talking about it.

To undo the change, revert it.

## A restart lets the server finish

The server of an agent is restarted now and then on purpose, for example after an update. The part that watches over it then asks it to close: "Please finish and go."

A server that hears this puts its things in order, step by step. It sends what still waits, writes down where each conversation stands, closes its files, and then leaves. If it hears a second call, it takes that as "Leave now": it closes its databases, gives back its lock and is gone.

The mistake was that both calls came at the same moment. The cleanup that was meant for leftover helpers also called the server itself. It is like asking a guest to pack in peace and holding the door open with the coat in your hand. The databases were safe, but the rest of the packing was cut short. This was found by reading the code on 14 December 2026.

Now the helpers are only written down first. The server gets the first call and up to three seconds. Whoever is still there after that gets the second call. A slow server then leaves by its own short way, and only if it does not listen even then is its session ended.

One thing was added for safety. The computer gives the number of a finished process to a new one at some point. Before each signal, the start time of the process is read again. If it is a different process by now, it gets no signal.

All of this was tried with simulated processes. No real server was restarted for it, so a look at the log after the first real restart is owed.

To undo the change, revert it.

## A failed notice names its step

Sometimes a reply of your agent can not be delivered right away. Then the agent wants to tell you that it is late. This note can fail too, for example when the server is just restarting.

If the note failed, the agent wrote one word into its diary: TypeError. That is like a parcel service that writes only "problem" on a card. Was the van broken, was the address missing, was nobody at home? Whoever wants to repair it has to guess.

Now the card says at which step it happened. Was it while the note was being saved, while it was being sent, or was the answer not a yes? If the computer also knows a plain reason, such as "nobody answered at that door", it writes that too.

It is just as important what it does not write. The text of an error can hold a name, a place or a secret. So the agent never copies it. It writes only words that stand in a short fixed list. If the reason is not on the list, it says nothing about it.

Nothing else changes. The note is tried again as before, and your reply is still delivered as before.

To undo the change, revert it.

## A delayed warning arrives once

When a scheduled job keeps failing, the scheduler sends a warning. Sometimes the outbox has to keep that warning until it can send it. On 12 December the scheduler treated the delay as a failed attempt and sent another copy. When the outbox delivered the first warning, the same problem appeared twice.

The scheduler now looks for two details before it leaves a delayed warning to the outbox. The warning must have a tracking number, and the reason for the delay must be one the outbox handles by trying again. Without those details, the scheduler keeps its usual responsibility for another attempt.

There is a second way a warning can look lost. The message service may have accepted it even though the system could not save the receipt. Sending it again just to obtain a receipt could give you another copy.

In both cases the scheduler records the attempt without claiming that you have seen the warning. If the job keeps failing, the next reminder can come after a day.

To undo the change, revert it.
