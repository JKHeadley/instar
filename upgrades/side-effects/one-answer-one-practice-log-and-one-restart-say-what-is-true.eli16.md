# One answer, one practice log and one restart say what is true

**Change class:** correction — corrects: observed: on 26 December 2026 the program held no part that can check an invite code, while the answer asked a person for one; on 25 December 2026 the practice check on writes suggested refusing saves that were right, because the recorded owner was out of date; read in the program on 26 December 2026 and shown by a test that fails on it: a restart that could not stop the old session went on and was reported as done — surface: the answer to a person without access when the agent is open by invitation only and the practice log of the check on writes and the result of restarting a session

These three small changes share no file and are tested together.

If your agent is open by invitation only, a person without access was asked for an invite code, although nothing could check one. Now the person reads that the owner decides who is added, followed by your contact hint if you have set one.

If your agent runs on several machines, a check in practice mode notes which saves it would refuse. For one kind it was wrong: a machine saving a session it runs itself is in the right. The check no longer suggests that. Nothing was ever refused because of it.

When a conversation hangs, the session behind it can be restarted: the old one is stopped, then a new one starts. If the stop failed, your agent went on anyway, typed into the old window and said it was done. Now it says that the session was not restarted.

To undo all three, revert the change.

## No invite code is asked for that nobody can check

Some agents are like a club: you can only come in when you are invited. When a stranger knocked, the agent said: please tell me your invite code.

But there was nobody behind the door who could read such a code. So the stranger tried a code, and the agent asked again. And again. That could go on for ever.

Now the agent tells the truth: this is by invitation only, and the owner decides who is added. If the owner has written down whom to ask, the agent says that too.

If somebody builds a real code checker one day, the agent asks for a code again, with the same words as before.

Who may come in has not changed at all. The agent does not say that it passed the question on, because in this setting it tells nobody. The stranger has to ask the owner directly.

An owner who wants to be told when somebody knocks can choose another setting, as before.

To undo the change, revert it.

## A running session may save its own record

An agent can run on several machines. To keep them from writing over each other, there is a list that says which machine owns which conversation. A newer check compares every save with that list. It runs in practice mode: it decides nothing and only notes what it would have refused. The notes are meant to show whether the check is good enough to be switched on one day.

For one kind of save the notes were wrong. A machine that saves the record of a session it is running right now is in the right, even when the list is behind. The check would have refused it.

Practice mode now leaves out this one suggestion. That alone could mislead: a quiet log might look like proof that the rule is fine. So the place in the code that keeps the check from being switched on now says the opposite. The rule was found wrong, a quiet log proves nothing about it, and it must be replaced first.

Nothing changes in how sessions are saved. A machine that is only on standby is still refused, as before.

To undo the change, revert it.

## A restart that could not stop the old session is not reported as done

When a conversation with an agent hangs, the session behind it can be restarted. That happens in two steps: the old session is stopped, then a new one is started under the same name.

The first step can fail. Another stop of the same session may already be under way, or the terminal may not confirm that the old window is gone.

Until now the restart went on to the second step anyway. It found the old window, because that still had the name. So it typed its text into the old window and reported that the session had been restarted. In truth it was the old session, as stuck as before, and it now had an extra text in its input.

For two special cases this was already prevented: when a Codex session moves to another account, and when a session belongs to no conversation. In those cases the restart ends with a refusal that says the session could not be stopped and was not restarted.

The change makes that refusal count for every session. It does so by removing a condition. Nothing new is added.

A restart whose first step works is unchanged. If the stop failed because another stop was already under way, the old window closes through that one, and the next message starts the conversation as usual.

One limit stays. A restart that is asked for over the web interface gets its answer before the restart runs. There a refusal is still only written into the server's log.

The fault was found by reading the code. We have not counted a real case, because the log reports success in exactly this case. A test that fails on the old code shows it.

There is no new setting. To undo the change, revert it.
