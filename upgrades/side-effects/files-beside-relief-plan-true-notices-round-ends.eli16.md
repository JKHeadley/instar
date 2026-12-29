# Old files read beside the server, relief after refusals, true notices and stuck rounds end

**Change class:** correction — corrects: observed: each count of recent activity asked the main thread of the server for the date of every Codex file, also of old files that were dropped at once; and a busy computer could refuse new work for minutes and still suggest no relief, because it had unused places for sessions; and the watchdog could report a session as closed although it was kept or had already ended, and the list of guards could leave out an active check of devices; and on 28 and 29 December 2026 one paired computer heard none of the others, once for nine hours and once for an hour and a half — surface: the count of recent usage, and the plan for moving quiet conversations, and the list of guards and the notices of the watchdog, and the round that asks the other computers for a sign of life

These four small changes share no file and are tested together.

When the agent counts recent activity, it checks which files changed lately. On a computer with a long history that kept the server from answering for a while. Now a helper beside the server does the checking, and the result is the same.

A computer can have free places for conversations and still be too busy to start one. After three minutes in which it refused new work, it may now suggest moving a quiet conversation, also when many places are free. Practice mode stays, so nothing is moved.

The watchdog could write that it had closed a stuck session although the session was still there or had ended by itself. Now it says so only when it is true. The list of guards also shows a check of devices that it had left out.

If one of your computers got stuck while it waited for another one, it could lose touch with all the others for hours, although everything looked fine. Now it gives up after two minutes and tries again. If it has heard nobody for ten minutes, the machine list says so.

To undo all four, revert the change.

## Old Codex files are checked beside the server, not in it

When the agent counts recent Codex activity, it has to check which files changed recently. A computer with a long history can have many more old files than recent ones. Even though the agent ignores old activity in the final count, checking the dates used to take time away from answering other requests.

The helper that already reads the records now checks their dates too. It returns the recent files in the same order and reports how many were outside the time window or too deep in the folders. The agent still checks the folders again next time, so a new entry in an old file can appear in the next count.

If the helper cannot finish, the server can use its previous way of checking the files. That round may take longer. No records are moved or deleted, and you do not need to change a setting.

To undo the change, revert it.

## A computer that keeps refusing new work can suggest a move

A computer can have space for more conversations and still be too busy to start one. For example, a few active conversations might use most of its processing time. The old planner waited until at least 85 percent of the conversation slots were occupied before it would suggest moving a quiet conversation elsewhere.

After a computer has refused new work for three minutes, the planner can now consider a quiet conversation even if many slots are free. It still checks that another computer has room and is accepting work. It still limits how often it can suggest moving the same conversation.

This update leaves practice mode in place. In that mode a suggestion is recorded and the conversation stays where it is. Before enabling moves, review a week of suggestions and make sure any computer that should never receive a conversation is excluded.

To undo the change, revert it.

## The watchdog says closed only when a session was closed

The guard list could omit an active device check. The watchdog could report a session as closed when it was protected or had already ended.

The list reads the same device setting as the server. The watchdog announces closure only after it actually terminates the session. The guard snapshot covers the default on development agents, the default elsewhere and explicit choices. The notification tests distinguish termination, protection and a session that has already ended.

The action text is shared by the watchdog and the notification formatter. A protected session remains open. An already absent session needs no announcement. The device limit, the decision to keep a session and the other watchdog messages stay unchanged.

For example, a session can be protected because work is still in progress. The person reading the notice can now distinguish that outcome from a session the monitor actually closed.

To undo the change, revert it.

## One endless answer no longer makes a computer deaf

Imagine a night guard in a big building. Every half hour the guard calls the guards of three other buildings and asks: "All well with you?" The rule says: finish one round of calls before you begin the next.

One night a guard picks up, says "One moment please", and never comes back to the phone. Our guard is polite and keeps waiting. Half an hour passes, then an hour, then the whole night. The next round never begins, because the first one has not ended. The two other guards would have answered at once, but nobody calls them any more.

The odd thing is that the others notice nothing. When they call our guard, there is always a friendly answer. So everybody believes that all is well.

Now the guard has a clock. If a round takes too long, the guard hangs up, writes one line in the book with the name of the building that kept him waiting, and starts a new round. The others are heard again.

There is a second small rule. Sometimes the lost voice comes back much later and finishes its old sentence. The guard no longer writes that down, because the book already holds newer notes, and an old note must never cover a newer one.

And a third one: if a guard has heard nobody for ten minutes, it now stands next to the guard's own name on the board. So the others can see it, even though that guard still answers the phone.

What the guards are allowed to do has not changed. Nobody gets a new key, and a door that was held shut stays shut. The clock only makes sure that one silent phone does not silence the whole house.

To undo the change, revert it.
